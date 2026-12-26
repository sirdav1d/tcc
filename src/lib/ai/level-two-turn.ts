import "server-only";
import { generateLeadReply, judgeDiagnosis, suggestQuestions } from "@/lib/ai/diagnosis";
import { hasLiveAiCredentials } from "@/lib/ai/model";
import { reviewDiagnosis } from "@/helpers/game/diagnosis-review";
import { advanceConversation, isPresentation, leadTexts, recordSubmission } from "@/helpers/game/diagnosis-turn";
import { levelTwoEvaluation, type LevelTwoOutcome } from "@/helpers/game/diagnosis-evaluation";
import { LEVEL_COMPLETION_FEEDBACK } from "@/constants/pedagogy";
import type { CurrentActor } from "@/types/auth";
import type { SimulationHistoryMessage, SimulationEvaluation, UserJourney } from "@/types/domain";
import type { DiagnosisProgress, DiagnosisStage, LeadCase, PedagogyScenario } from "@/types/pedagogy";
import type { AiTurnAdmission, ArenaPhase, SimulationPersonaContext, TurnKind } from "@/types/simulation";

export type LevelTwoTurnInput = {
  turnId: string; sessionId: string; kind: TurnKind; message: string; phase: ArenaPhase; journey: UserJourney;
  scenario: PedagogyScenario; history: SimulationHistoryMessage[]; progress: DiagnosisProgress; personaContext: SimulationPersonaContext; leadName: string;
};
export type LevelTwoTurnOptions = {
  actor?: CurrentActor; abortSignal?: AbortSignal; preadmitted?: AiTurnAdmission;
  admitFallback: (model: string) => Promise<AiTurnAdmission>;
  // The ideas may repeat the model that wrote the reply, which a fallback admission refuses.
  admitIdeas: (model: string) => Promise<AiTurnAdmission>;
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
};
export type LevelTwoTurnResult = { evaluation: SimulationEvaluation; diagnosis: DiagnosisProgress; completedStages: DiagnosisStage[] };

// Level two has no deterministic fallback: without live AI, or with a case that was never written, the turn rejects.
export async function simulateLevelTwoTurn(input: LevelTwoTurnInput, options: LevelTwoTurnOptions): Promise<LevelTwoTurnResult> {
  if (!(process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials())) throw new Error("This level requires live AI");
  if (!input.scenario.leadCase) throw new Error("Level two case is missing");
  return input.kind === "diagnosis" ? judgeTurn(input, input.scenario.leadCase, options) : replyTurn(input, input.scenario.leadCase, options);
}

// The reserved attempt pays for the first model that answers; every other model is admitted as a fallback.
function replyAdmitter(options: LevelTwoTurnOptions) {
  let spent = false;
  return async (model: string) => {
    const reserved = !spent && options.preadmitted?.model === model ? options.preadmitted : null;
    spent = true;
    return reserved ?? options.admitFallback(model);
  };
}

async function replyTurn(input: LevelTwoTurnInput, leadCase: LeadCase, options: LevelTwoTurnOptions): Promise<LevelTwoTurnResult> {
  const reply = await generateLeadReply({ leadCase, scenario: input.scenario, history: input.history, message: input.message, sessionId: input.sessionId, told: input.progress.toldClues.map((clue) => clue.clueId) }, {
    actor: options.actor, personaContext: input.personaContext, revealedFactIds: [], admitReply: replyAdmitter(options),
    abortSignal: options.abortSignal, onPartial: options.onPartial,
  });
  const step = advanceConversation({ progress: input.progress, leadCase, told: reply.toldClues, presentation: isPresentation(input.history) });
  const evaluation = levelTwoEvaluation(input, {
    leadReplyText: reply.leadReplyText, feedback: "", failureCodes: [], evidenceIds: [], outcome: noOutcome(),
    ideas: await nextIdeas(input, leadCase, { text: reply.leadReplyText, progress: step.progress }, options),
    closingText: step.closing ? leadCase.closing[step.closing] : undefined, modelUsed: reply.model, usage: reply.usage,
  });
  return { evaluation, diagnosis: step.progress, completedStages: step.completed };
}

// The challenge never suggests a question. Ideas are an extra: when they fail, the panel falls back to the ones written with the case.
async function nextIdeas(input: LevelTwoTurnInput, leadCase: LeadCase, reply: { text: string; progress: DiagnosisProgress }, options: LevelTwoTurnOptions): Promise<string[] | undefined> {
  if (input.phase !== "simulation" || reply.progress.moment !== "conversation") return undefined;
  const history: SimulationHistoryMessage[] = [...input.history, { role: "user", content: input.message }, { role: "assistant", content: reply.text }];
  const told = new Set(reply.progress.toldClues.map((clue) => clue.clueId));
  const pending = leadCase.clues.filter((clue) => clue.decisive && !told.has(clue.id));
  try {
    return await suggestQuestions({ market: input.scenario.context.market, need: leadCase.need, pending, history, sessionId: input.sessionId }, { actor: options.actor, admit: options.admitIdeas });
  } catch (error) {
    console.error("Level two ideas failed.", { errorName: error instanceof Error ? error.name : typeof error });
    return undefined;
  }
}

async function judgeTurn(input: LevelTwoTurnInput, leadCase: LeadCase, options: LevelTwoTurnOptions): Promise<LevelTwoTurnResult> {
  const { judgement, usage, model } = await judgeDiagnosis({ leadCase, history: input.history, diagnosis: input.message, sessionId: input.sessionId }, {
    actor: options.actor, preadmitted: options.preadmitted, admitFallback: options.admitFallback, abortSignal: options.abortSignal,
  });
  const { opening, replies } = leadTexts(input.history);
  const review = reviewDiagnosis({ judgement, diagnosis: input.message, need: leadCase.need, opening, leadReplies: replies, clues: leadCase.clues, told: input.progress.toldClues });
  const verdict = recordSubmission(input.progress, { text: input.message, review, comment: judgement.comment, phase: input.phase, leadName: input.leadName });
  const outcome: LevelTwoOutcome = { gameOver: verdict.lost, levelCompleted: verdict.approved && input.phase === "boss", simulationWin: verdict.approved && input.phase === "simulation" };
  const evaluation = levelTwoEvaluation(input, {
    leadReplyText: judgement.comment,
    feedback: verdict.approved ? LEVEL_COMPLETION_FEEDBACK[2] ?? "" : verdict.progress.notice ?? "",
    failureCodes: review.problem ? [`diagnosis:${review.problem}`] : [],
    evidenceIds: verdict.approved ? [`${input.turnId}:need-concluded`, `${input.turnId}:need-supported`] : [],
    outcome, modelUsed: model, usage,
  });
  return { evaluation, diagnosis: verdict.progress, completedStages: [] };
}

function noOutcome(): LevelTwoOutcome {
  return { gameOver: false, levelCompleted: false, simulationWin: false };
}
