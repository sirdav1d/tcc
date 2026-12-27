import "server-only";
import { classifyLevelOneIntents } from "@/lib/ai/level-one";
import { bookMeeting, playHandoff, type HandoffCriterion } from "@/lib/ai/handoff-turn";
import { simulateLevelThreeTurn } from "@/lib/ai/level-three-turn";
import { simulateLevelTwoTurn, type LevelTwoTurnInput, type LevelTwoTurnOptions, type LevelTwoTurnResult } from "@/lib/ai/level-two-turn";
import { hasLiveAiCredentials } from "@/lib/ai/model";
import { modelsFailed } from "@/lib/ai/negotiation";
import { simulateLeadResponse } from "@/lib/ai/simulator";
import { PEDAGOGY_RUBRICS, QUALIFIED_REPLIES, SALE_RESERVE_LINES, WRONGLY_QUALIFIED_REPLIES } from "@/constants/pedagogy";
import { levelTwoEvaluation, type LevelTwoOutcome } from "@/helpers/game/diagnosis-evaluation";
import { advanceConversation, EMPTY_DIAGNOSIS_PROGRESS, isPresentation } from "@/helpers/game/diagnosis-turn";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import { acceptedClues, stagesOf } from "@/helpers/game/lead-case";
import { requestedIcpFactIds } from "@/helpers/game/icp-evidence";
import { levelOneDecision } from "@/helpers/game/level-one-decision";
import { INTRODUCTION_QUESTION } from "@/helpers/game/level-one-progress";
import { criterionEvidence } from "@/helpers/game/level-three-record";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { advanceSale, momentHistory, type SaleStep } from "@/helpers/game/opportunity";
import { profileClosed, saleLevel } from "@/helpers/game/opportunity-record";
import { countedMessages, criteriaInWords, NO_AI_MODEL, NO_AI_USAGE, reserveProblemClues, reserveProfileTurn, writtenClues } from "@/helpers/game/opportunity-reserve";
import { evaluateSdrInput, levelOutcomeFlags } from "@/helpers/game/pedagogy";
import { normalizeText } from "@/helpers/game/red-flags";
import { askedStages, isCourtesy, questionsOf } from "@/helpers/game/seller-question";
import { pick, stableHash } from "@/helpers/game/personas";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";
import type { DiagnosisProgress, LevelOneIntents, SaleMoment, SaleProgress, SaleTurnFacts, ToldClue } from "@/types/pedagogy";
import type { SimulationPedagogyState, TurnKind } from "@/types/simulation";

// `input` is the whole turn, with the progress of each moment; `history` is the whole conversation.
export type SaleTurnInput = Omit<LevelTwoTurnInput, "progress"> & { input: SimulationInput; sale: SaleProgress };
type SaleCriterion = "fit-decision" | "need-checked" | "cause-isolated" | "response-aligned" | HandoffCriterion;
// Only what the moment of the turn writes: a missing key keeps what the attempt has.
type MomentProgress = Partial<Pick<SimulationPedagogyState, "diagnosis" | "negotiation" | "handoff" | "evidence" | "revealedFactIds">>;
type MomentTurn = { evaluation: SimulationEvaluation; facts: Partial<SaleTurnFacts>; proved: SaleCriterion[] } & MomentProgress;
type Play = (turn: SaleTurnInput, options: LevelTwoTurnOptions) => Promise<MomentTurn>;
type SaleTurnResult = { evaluation: SimulationEvaluation; sale: SaleProgress } & MomentProgress;

const levelOneInput = ({ input, history }: SaleTurnInput): SimulationInput => ({ ...input, levelId: 1, confirmedHistory: history });

function assessProfile({ scenario, previousEvidence = [], sourceTurnId, sessionId, intents, turnKind, disclosedFactIds }: SimulationInput) {
  return evaluateLevelEvidence({
    levelId: 1, scenario: scenario!, previousEvidence, sourceTurnId: sourceTurnId ?? sessionId, intents, decision: levelOneDecision(turnKind), disclosedFactIds,
  });
}

function reserveOrThrow(error: unknown, signal: AbortSignal | undefined, moment: SaleMoment) {
  if (!modelsFailed(error, signal)) throw error;
  console.error("Sale reserve used.", { moment, errorName: error instanceof Error ? error.name : typeof error });
}

const AI_FAILED = { modelUsed: NO_AI_MODEL, ttfbMs: null, aiFallbackReason: "live-ai-provider-or-schema-error" } as const;
const NOTHING_ASKED: LevelOneIntents = { asked: [], decision: "none", reason: "none", respectful: true };

type ProfileReply = { evaluation: SimulationEvaluation; intents: LevelOneIntents; understood: boolean };

const saysYes = ({ scenario, personaContext }: SaleTurnInput) => pick(SALE_RESERVE_LINES[personaContext.persona.disc].introduced, stableHash(`${scenario.id}:introduced`));

// The lead answers with the facts of the case. `intents` is what was read in the message; with nothing read, its words say what it asks.
function writtenProfile(turn: SaleTurnInput, intents: LevelOneIntents = NOTHING_ASKED): ProfileReply {
  const answer = reserveProfileTurn({ message: turn.message, scenario: turn.scenario, asked: intents.asked });
  const read = { ...intents, asked: answer?.asked ?? [] };
  const disclosures = answer?.disclosures ?? [];
  const disclosedFactIds = disclosures.map(({ factId }) => factId);
  const { askAgain } = SALE_RESERVE_LINES[turn.personaContext.persona.disc];
  // "Posso te perguntar uma coisa?" gets the same yes as the introduction.
  const introduction = isPresentation(turn.history) || isCourtesy(turn.message);
  return {
    evaluation: {
      ...evaluateSdrInput({ ...levelOneInput(turn), intents: read, disclosedFactIds }), intents: read, disclosures, disclosedFactIds,
      leadReplyText: answer?.leadReplyText ?? (introduction ? saysYes(turn) : askAgain),
    },
    intents: read, understood: answer !== null || introduction,
  };
}

// The lead may only state what the reading of the message asked for, so the message is read before it is answered. A good question always gets
// its answer: when the AI does not give it, the lead says the line of the case.
async function answerProfile(turn: SaleTurnInput, { admitIdeas, preadmitted, admitFallback, ...options }: LevelTwoTurnOptions): Promise<ProfileReply> {
  const unread = levelOneInput(turn);
  let intents: LevelOneIntents | undefined;
  try {
    const read = await classifyLevelOneIntents(unread, { actor: options.actor, abortSignal: options.abortSignal, preadmitted, admitFallback });
    const icp = turn.scenario.icp!;
    intents = { ...read.intents, asked: [...new Set([...read.intents.asked, ...criteriaInWords(turn.message, icp)])] };
    const input = { ...unread, intents };
    const evaluation = await simulateLeadResponse(input, { ...options, personaContext: turn.personaContext, admitReply: admitIdeas, revealedFactIds: assessProfile(input).revealedFactIds });
    // The reading often lists again a criterion the lead has already answered, and nobody tells the same thing twice.
    const known = new Set((unread.previousEvidence ?? []).filter(({ kind }) => kind === "observed").flatMap(({ factIds }) => factIds));
    const open = intents.asked.filter((ref) => requestedIcpFactIds(icp, [ref]).some((factId) => !known.has(factId)));
    const told = new Set(evaluation.disclosedFactIds);
    if (requestedIcpFactIds(icp, open).every((factId) => told.has(factId))) return { evaluation, intents, understood: true };
    const written = writtenProfile(turn, { ...intents, asked: open });
    return { ...written, evaluation: { ...evaluation, ...written.evaluation } };
  } catch (error) {
    reserveOrThrow(error, options.abortSignal, "profile");
    const written = writtenProfile(turn, intents);
    return { ...written, evaluation: { ...written.evaluation, ...AI_FAILED } };
  }
}

// The ready message of the button, which asks nothing else. The lead only has to say yes, so no AI is called.
const isIntroduction = ({ message, history }: Pick<SaleTurnInput, "message" | "history">) =>
  isPresentation(history) && questionsOf(message).length === 1 && normalizeText(message).trim().endsWith(normalizeText(INTRODUCTION_QUESTION));

function introduce(turn: SaleTurnInput): ProfileReply {
  const written = writtenProfile({ ...turn, message: "" });
  return { ...written, evaluation: { ...written.evaluation, modelUsed: NO_AI_MODEL, ttfbMs: null } };
}

const playProfile: Play = async (turn, options) => {
  if (!(process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials())) throw new Error("This level requires live AI");
  const { evaluation, intents, understood } = isIntroduction(turn) ? introduce(turn) : await answerProfile(turn, options);
  const { evidence, revealedFactIds } = assessProfile({ ...levelOneInput(turn), intents, disclosedFactIds: evaluation.disclosedFactIds });
  const conversation = [...countedMessages(turn.history), { role: "user" as const, content: turn.message }];
  return { evaluation, evidence, revealedFactIds, facts: { profileClosed: understood && profileClosed({ scenario: turn.scenario, evidence, conversation }) }, proved: [] };
};

// The lead tells the next fact of the case, by the same rules that count the questions of level two.
function reserveProblem(turn: SaleTurnInput, progress: DiagnosisProgress): LevelTwoTurnResult {
  const { leadCase } = turn.scenario;
  if (!leadCase) throw new Error("Level two case is missing");
  const told = reserveProblemClues({ message: turn.message, progress, leadCase });
  const { leadReplyText, toldClues } = writtenClues(told);
  const step = advanceConversation({ progress, leadCase, told: toldClues, presentation: isPresentation(turn.history) });
  const closingText = step.closing ? leadCase.closing[step.closing] : undefined;
  const evaluation = writtenEvaluation(turn, leadReplyText || (isCourtesy(turn.message) ? saysYes(turn) : SALE_RESERVE_LINES[turn.personaContext.persona.disc].askAgain), closingText);
  return { evaluation: { ...evaluation, ...AI_FAILED }, diagnosis: step.progress, completedStages: step.completed };
}

// Sellers ask what the lead uses while they check its profile. Nobody asks the same thing twice, so that answer counts from the start.
function toldInProfile({ input, scenario }: SaleTurnInput): ToldClue[] {
  const clues = (scenario.leadCase?.clues ?? []).filter(({ stage }) => stage === "today");
  const history = input.confirmedHistory ?? [];
  return history.flatMap(({ role, content }, at) => {
    const reply = history[at + 1]?.content;
    return role === "user" && reply && askedStages(content).has("today") ? acceptedClues(clues.map(({ id }) => ({ clueId: id, quote: reply })), clues, reply) : [];
  }).slice(0, 1);
}

const playProblem: Play = async (turn, options) => {
  const { diagnosis = EMPTY_DIAGNOSIS_PROGRESS } = turn.input;
  // Level two takes the first message for the introduction and does not count it. Here the seller has already done that, so it is counted before.
  const progress = isPresentation(turn.history) ? { ...diagnosis, questions: diagnosis.questions + 1, toldClues: toldInProfile(turn) } : diagnosis;
  const played = await simulateLevelTwoTurn({ ...turn, progress }, options).catch((error) => {
    reserveOrThrow(error, options.abortSignal, "problem");
    return reserveProblem(turn, progress);
  });
  if (played.completedStages.length < stagesOf(turn.scenario.leadCase?.clues ?? []).length) {
    return { evaluation: played.evaluation, diagnosis: played.diagnosis, facts: { diagnosisMoment: played.diagnosis.moment }, proved: [] };
  }
  // Level two says goodbye on the tenth question whatever was told. Here the stages are enough, and the conversation goes on.
  const evaluation = { ...played.evaluation, closingText: undefined };
  return { evaluation, diagnosis: { ...played.diagnosis, moment: "ready" }, facts: { diagnosisMoment: "ready" }, proved: ["need-checked"] };
};

const playOffer: Play = async (turn, options) => {
  const { evaluation, negotiation, observed } = await simulateLevelThreeTurn({ ...turn, progress: turn.input.negotiation ?? EMPTY_NEGOTIATION_PROGRESS, conversation: turn.input.confirmedHistory }, options);
  const proved = observed.filter((criterion) => criterion !== "acknowledged");
  const negotiationOutcome = proved.includes("response-aligned") ? "won" : evaluation.gameOver ? "lost" : "active";
  // The evidence is recorded under the criteria of this level, so the ids of level three name nothing.
  return { evaluation: { ...evaluation, evidenceIds: [], ...(evaluation.modelUsed === NO_AI_MODEL ? AI_FAILED : {}) }, negotiation, facts: { negotiationOutcome }, proved };
};

// Level one judges the button and says goodbye; a lead that was rightly qualified stays and invites the questions.
const decideProfile: Play = async (turn) => {
  const input = levelOneInput(turn);
  const evaluation = await simulateLeadResponse(input, { personaContext: turn.personaContext });
  const { evidence, revealedFactIds } = assessProfile(input);
  const qualified = evaluation.gameOver ? WRONGLY_QUALIFIED_REPLIES : QUALIFIED_REPLIES;
  return {
    evaluation: turn.kind === "qualify" ? { ...evaluation, leadReplyText: qualified[turn.personaContext.persona.disc] } : evaluation,
    evidence, revealedFactIds, facts: { fits: turn.scenario.icp?.failing === null }, proved: evaluation.gameOver ? [] : ["fit-decision"],
  };
};

// A line of the case, said with no AI.
function writtenEvaluation({ input }: SaleTurnInput, leadReplyText: string, closingText?: string): SimulationEvaluation {
  return levelTwoEvaluation({ journey: input.journey, phase: input.phase, levelId: saleLevel(input.levelId) }, {
    leadReplyText, closingText, feedback: "", failureCodes: [], evidenceIds: [], outcome: outcomeOf("active", input.phase), modelUsed: NO_AI_MODEL, usage: NO_AI_USAGE,
  });
}

const sendOffer: Play = async (turn) => {
  if (!turn.scenario.sale) throw new Error("Sale case is missing");
  return { evaluation: writtenEvaluation(turn, turn.scenario.sale.objectionLine), facts: {}, proved: [] };
};

// The buttons are turns with no AI; every other message belongs to the level that taught its moment.
const BUTTON_TURNS: Partial<Record<TurnKind, Play>> = { qualify: decideProfile, disqualify: decideProfile, offer: sendOffer, schedule: bookMeeting };
const MOMENT_TURNS: Partial<Record<SaleMoment, Play>> = { profile: playProfile, problem: playProblem, offer: playOffer, handoff: playHandoff };

// The turns whose reply is written, so the call reserved for them is never made.
export const isWrittenSaleTurn = ({ kind, sale, ...turn }: Pick<SaleTurnInput, "kind" | "sale" | "message" | "history">) =>
  kind in BUTTON_TURNS || (sale.moment === "profile" && isIntroduction(turn));

const outcomeOf = (outcome: SaleStep["outcome"], phase: SimulationInput["phase"]): LevelTwoOutcome => ({
  gameOver: outcome === "lost", levelCompleted: outcome === "won" && phase === "boss", simulationWin: outcome === "won" && phase === "simulation",
});

// The level of the moment judged the message by its own rules; whether the attempt ended is for the sale to say.
function saleEvaluation({ input }: SaleTurnInput, evaluation: SimulationEvaluation, step: SaleStep, evidenceIds: string[]): SimulationEvaluation {
  const levelId = saleLevel(input.levelId);
  const outcome = outcomeOf(step.outcome, input.phase);
  return {
    ...evaluation,
    evidenceIds: [...(evaluation.evidenceIds ?? []), ...evidenceIds],
    techniqueIdentified: PEDAGOGY_RUBRICS[levelId].technique,
    gameOver: outcome.gameOver, levelCompleted: outcome.levelCompleted,
    ...levelOutcomeFlags({ journey: input.journey, phase: input.phase, levelId }, outcome),
    // Level five gives no ideas, not even in the simulation.
    ...(levelId === 5 ? { levelTwo: undefined } : {}),
  };
}

export async function simulateSaleTurn(input: SaleTurnInput, options: LevelTwoTurnOptions): Promise<SaleTurnResult> {
  const { kind, sale, history, turnId } = input;
  const play = BUTTON_TURNS[kind] ?? MOMENT_TURNS[sale.moment];
  if (!play) throw new Error("This part of the sale cannot be played");
  const { evaluation, facts, proved, ...progress } = await play({ ...input, history: momentHistory(sale, history) }, options);
  const levelId = saleLevel(input.input.levelId);
  // The seller's message, the lead's reply and, when there is one, the lead's closing line.
  const messages = history.length + (evaluation.closingText ? 3 : 2);
  const step = advanceSale(sale, { levelId, kind, messages, ...facts });
  const recorded = criterionEvidence(turnId, proved, levelId);
  const evidence = [...(progress.evidence ?? input.input.previousEvidence ?? []), ...recorded];
  return { ...progress, evaluation: saleEvaluation(input, evaluation, step, recorded.map(({ id }) => id)), sale: step.sale, evidence };
}
