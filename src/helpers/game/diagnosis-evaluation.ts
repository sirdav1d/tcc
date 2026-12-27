import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { levelOutcomeFlags } from "./pedagogy";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

export type LevelTwoOutcome = { gameOver: boolean; levelCompleted: boolean; simulationWin: boolean };
type EvaluationParts = {
  leadReplyText: string; feedback: string; closingText?: string; ideas?: string[]; failureCodes: string[]; evidenceIds: string[];
  outcome: LevelTwoOutcome; modelUsed: string; usage: AiAttemptUsage;
};

// The evaluation of a turn judged by the AI (levels two to five). Its usage and outcome follow the rules every level shares.
export function levelTwoEvaluation(input: Pick<SimulationInput, "journey" | "phase"> & { levelId?: 2 | 3 | 4 | 5 }, parts: EvaluationParts): SimulationEvaluation {
  const { usage, outcome } = parts;
  const levelId = input.levelId ?? 2;
  return {
    ruleVersion: PEDAGOGY_RULE_VERSION,
    failureCodes: parts.failureCodes,
    evidenceIds: parts.evidenceIds,
    leadReplyText: parts.leadReplyText,
    ...(parts.ideas?.length ? { levelTwo: { vagueFactId: null, ideas: parts.ideas } } : {}),
    ...(parts.closingText ? { closingText: parts.closingText } : {}),
    techniqueIdentified: PEDAGOGY_RUBRICS[levelId].technique,
    feedback: parts.feedback,
    gameOver: outcome.gameOver,
    levelCompleted: outcome.levelCompleted,
    promptInjectionDetected: false,
    ...levelOutcomeFlags({ ...input, levelId }, outcome),
    modelUsed: parts.modelUsed,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    totalTokens: usage.promptTokens + usage.completionTokens,
    estimatedCostUsd: usage.estimatedCostUsd ?? undefined,
    ttfbMs: usage.ttfbMs,
    modelLatencyMs: usage.durationMs,
    usageAccounted: true,
  };
}
