import type { AttemptDiagnosis } from "@/types/simulation";

export const DIAGNOSIS_ATTEMPT_ID = "22222222-2222-4222-8222-222222222222";

export function buildAttemptDiagnosis(overrides: Partial<AttemptDiagnosis> = {}): AttemptDiagnosis {
  return {
    moment: "conversation", questions: 2, submissionsLeft: 2, notice: null, draft: null, result: null,
    stages: [{ id: "today", done: false }, { id: "obstacle", done: false }, { id: "goal", done: false }],
    hints: [],
    ...overrides,
  };
}
