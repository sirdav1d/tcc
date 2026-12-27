import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import type {
  AssessmentEvidence,
  NegotiationCase,
  NegotiationProgress,
} from "@/types/pedagogy";

export type LevelThreeCriterion =
  | "acknowledged"
  | "cause-isolated"
  | "response-aligned";

// A criterion is observed on the turn that proves it, once: the step must be new in this turn.
export function observedCriteria(
  before: NegotiationProgress,
  after: NegotiationProgress,
  won: boolean,
): LevelThreeCriterion[] {
  return [
    ...(!before.acknowledged && after.acknowledged
      ? ["acknowledged" as const]
      : []),
    ...(!before.told.reason && after.told.reason
      ? ["cause-isolated" as const]
      : []),
    ...(won ? ["response-aligned" as const] : []),
  ];
}

export function criterionEvidence(
  turnId: string,
  observed: string[],
  levelId: 3 | 4 | 5 = 3,
): AssessmentEvidence[] {
  return observed.map(
    (criterion): AssessmentEvidence => ({
      id: `${turnId}:n${levelId}.${criterion}:observed`,
      criterionId: `n${levelId}.${criterion}`,
      sourceTurnId: turnId,
      kind: "observed",
      ruleVersion: PEDAGOGY_RULE_VERSION,
      factIds: [],
    }),
  );
}

// The answer-dependent counters and the objection are told only once the attempt has ended, as the lead's DiSC is. `fictional` is already visible in the active attempt.
export function negotiationTelemetry(
  negotiation: NegotiationCase,
  progress: NegotiationProgress,
  ended: boolean,
) {
  return {
    messages: progress.messages,
    stagesAt: {
      acknowledge: progress.acknowledged?.at ?? null,
      reason: progress.told.reason?.at ?? null,
      answer: progress.convinced?.at ?? null,
    },
    mistakes: progress.mistakes,
    fictional: negotiation.fictional,
    ...(ended
      ? {
          objection: negotiation.objection,
          literal: negotiation.literal,
          offersBeforeRight: progress.offeredIds.filter(
            (id) => id !== negotiation.answerId,
          ).length,
        }
      : {}),
  };
}
