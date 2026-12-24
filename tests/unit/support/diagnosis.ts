import type { AssessmentEvidence, DiagnosisCase, LevelTwoIntents } from "@/types/pedagogy";

export const diagnosisCase: DiagnosisCase = { symptom: "O caixa vive travando.", cause: "Os computadores são antigos e não rodam o sistema novo.",
  consequence: "Forma fila e os clientes desistem.", impact: { value: 12, unit: "vendas perdidas", period: "por semana" } };
const noSummary = { present: false, cause: "absent", consequence: "absent", value: 0, period: "not-said" } as const;
export const levelTwoIntents = (overrides: Partial<LevelTwoIntents> = {}): LevelTwoIntents => ({ asked: [], summary: noSummary, offersSolution: false, respectful: true, ...overrides });
// What the provider answers: the same intents plus the snippets it copied from the message.
export const classifiedIntents = (overrides: Partial<LevelTwoIntents> = {}, quotes: { causeQuote?: string; consequenceQuote?: string } = {}) => {
  const intents = levelTwoIntents(overrides);
  return { ...intents, summary: { ...intents.summary, causeQuote: "", consequenceQuote: "", ...quotes } };
};
export const confirmedSummary: LevelTwoIntents["summary"] = { present: true, cause: "matches", consequence: "matches", value: 12, period: "por semana" };

// The three facts the lead already confirmed in an earlier turn, in the order the rules expect them.
export function knownDiagnosisEvidence(): AssessmentEvidence[] {
  return [
    { id: "prior:n2.cause-investigated:observed", criterionId: "n2.cause-investigated", sourceTurnId: "prior", kind: "observed", ruleVersion: "pedagogy-v2", factIds: ["pain-cause"] },
    { id: "prior:n2.consequence-investigated:observed", criterionId: "n2.consequence-investigated", sourceTurnId: "prior", kind: "observed", ruleVersion: "pedagogy-v2", factIds: ["pain-consequence"] },
    { id: "prior:n2.impact-measured:observed", criterionId: "n2.impact-measured", sourceTurnId: "prior", kind: "observed", ruleVersion: "pedagogy-v2", factIds: ["pain-impact"] },
  ];
}
