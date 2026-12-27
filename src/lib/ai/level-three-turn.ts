import "server-only";
import { hasLiveAiCredentials } from "@/lib/ai/model";
import { negotiate, suggestNegotiationLines, usefulNegotiationLines } from "@/lib/ai/negotiation";
import type { LevelTwoTurnInput, LevelTwoTurnOptions } from "@/lib/ai/level-two-turn";
import { LEVEL_COMPLETION_FEEDBACK } from "@/constants/pedagogy";
import { toldBeforeOffer } from "@/helpers/ai/level-one-prompts";
import { levelTwoEvaluation, type LevelTwoOutcome } from "@/helpers/game/diagnosis-evaluation";
import { criterionEvidence, observedCriteria, type LevelThreeCriterion } from "@/helpers/game/level-three-record";
import { NO_AI_MODEL } from "@/helpers/game/opportunity-reserve";
import type { SimulationEvaluation, SimulationHistoryMessage } from "@/types/domain";
import type { NegotiationCase, NegotiationDecision, NegotiationProgress } from "@/types/pedagogy";

// `conversation` comes only from a sale, whose lead has said things before the offer.
export type LevelThreeTurnInput = Omit<LevelTwoTurnInput, "progress" | "kind"> & { progress: NegotiationProgress; conversation?: SimulationHistoryMessage[] };
type LevelThreeTurnResult = { evaluation: SimulationEvaluation; negotiation: NegotiationProgress; observed: LevelThreeCriterion[] };

// Level three has no deterministic fallback: without live AI, or with a case that was never written, the turn rejects.
export async function simulateLevelThreeTurn(input: LevelThreeTurnInput, options: LevelTwoTurnOptions): Promise<LevelThreeTurnResult> {
  if (!(process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials())) throw new Error("This level requires live AI");
  const negotiationCase = input.scenario.negotiation;
  if (!negotiationCase) throw new Error("Level three case is missing");
  const result = await negotiate({
    negotiation: negotiationCase, scenario: input.scenario, progress: input.progress, history: input.history, message: input.message,
    phase: input.phase, leadName: input.leadName, sessionId: input.sessionId, conversation: input.conversation,
  }, {
    actor: options.actor, abortSignal: options.abortSignal, preadmitted: options.preadmitted, admitFallback: options.admitFallback,
    admitReply: options.admitIdeas, personaContext: input.personaContext, onPartial: options.onPartial,
  });
  const { decision, progress } = result;
  const observed = observedCriteria(input.progress, progress, decision.outcome === "won");
  const outcome: LevelTwoOutcome = {
    gameOver: decision.outcome === "lost",
    levelCompleted: decision.outcome === "won" && input.phase === "boss",
    simulationWin: decision.outcome === "won" && input.phase === "simulation",
  };
  const evaluation = levelTwoEvaluation({ journey: input.journey, phase: input.phase, levelId: 3 }, {
    leadReplyText: result.leadReplyText, closingText: result.closingText, feedback: turnFeedback(decision, progress.notice),
    failureCodes: decision.mistake ? [`violated:${decision.mistake.kind}`] : [],
    evidenceIds: criterionEvidence(input.turnId, observed).map((item) => item.id),
    ideas: await nextIdeas(input, negotiationCase, { text: result.leadReplyText, progress, active: decision.outcome === "active", written: result.model === NO_AI_MODEL }, options),
    outcome, modelUsed: result.model, usage: result.usage,
  });
  return { evaluation, negotiation: progress, observed };
}

function turnFeedback(decision: NegotiationDecision, notice: string | null): string {
  return decision.outcome === "won" ? LEVEL_COMPLETION_FEEDBACK[3] ?? "" : notice ?? "";
}

// Ideas are an extra: they come only in an active simulation, never at level five, and when they fail the reply stands alone.
async function nextIdeas(
  input: LevelThreeTurnInput,
  negotiationCase: NegotiationCase,
  reply: { text: string; progress: NegotiationProgress; active: boolean; written: boolean },
  options: LevelTwoTurnOptions,
): Promise<string[] | undefined> {
  if (input.phase !== "simulation" || !reply.active || input.scenario.levelId === 5) return undefined;
  const history: SimulationHistoryMessage[] = [...input.history, { role: "user", content: input.message }, { role: "assistant", content: reply.text }];
  // Every model has just failed, so the player does not wait for them again.
  if (reply.written) return usefulNegotiationLines({ negotiation: negotiationCase, progress: reply.progress, history });
  try {
    return await suggestNegotiationLines({ negotiation: negotiationCase, progress: reply.progress, market: input.scenario.context.market, history, sessionId: input.sessionId, told: toldBeforeOffer(input.scenario) },
      { actor: options.actor, admit: options.admitIdeas });
  } catch (error) {
    console.error("Level three ideas failed.", { errorName: error instanceof Error ? error.name : typeof error });
    return undefined;
  }
}
