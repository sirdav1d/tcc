import { LEVEL_ONE_STEP_INSTRUCTIONS, LEVEL_TWO_STEPS } from "@/constants/pedagogy";
import type { buildLevelOneProgress } from "@/helpers/game/level-one-progress";
import type { AttemptChecklistItem } from "@/types/simulation";

type LevelOneProgress = ReturnType<typeof buildLevelOneProgress>;

// The attempt only receives its checklist with the lead's first message. Until then the panel shows the same four items, all pending.
export function buildPendingDiagnosis(): AttemptChecklistItem[] {
  return LEVEL_TWO_STEPS.map(({ id, label }) => ({ id, label, state: "pending" as const }));
}

// Level 2 has no decision step. Nothing pending only happens when the attempt ended, and the support hides the decision for an ended attempt.
export function buildLevelTwoProgress(checklist: AttemptChecklistItem[], vagueFactId: string | null): LevelOneProgress {
  const pending = new Set(checklist.filter((item) => item.state === "pending").map((item) => item.id));
  const vague = LEVEL_TWO_STEPS.find((step) => step.factId === vagueFactId);
  const current = vague && pending.has(vague.id) ? vague : LEVEL_TWO_STEPS.find((step) => pending.has(step.id));
  if (!current) return { currentStep: null, decisionReady: true, decisionInstruction: LEVEL_ONE_STEP_INSTRUCTIONS.decision, decisionExamples: null };
  const instruction = current === vague ? `${LEVEL_ONE_STEP_INSTRUCTIONS.retry} ${current.instruction}` : current.instruction;
  return { currentStep: { factId: current.id, label: current.label, instruction, example: current.example }, decisionReady: false, decisionInstruction: LEVEL_ONE_STEP_INSTRUCTIONS.decision, decisionExamples: null };
}
