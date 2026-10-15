import { z } from "zod";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import type { AssessmentEvent } from "@/types/analytics";
import type { TelemetryRecord } from "@/types/domain";
const assessmentSchema = z.object({
  sessionId: z.string().min(1), turnId: z.string().min(1), levelId: z.union([z.literal(0),z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5)]),
  ruleVersion: z.literal(PEDAGOGY_RULE_VERSION), applicableCriteria: z.array(z.string()), failureCodes: z.array(z.string()),
  technique: z.enum(["superficial", "triagem", "investigacao_de_dor", "acolhimento_de_objecao", "qualificacao_avancada", "fechamento"]),
  terminalOutcome: z.enum(["active", "won", "lost"]), success: z.boolean(),
});
const statementSchema = z.object({ verb: z.object({ id: z.literal("evaluated-turn") }), result: z.object({ success: z.boolean(), extensions: z.record(z.string(), z.unknown()) }) });
export function readAssessmentEvents(records: TelemetryRecord[]): AssessmentEvent[] {
  return records.toSorted((a,b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).flatMap((record) => {
    const statement = statementSchema.safeParse(record.xapiStatement);
    if (!statement.success) return [];
    const parsed = assessmentSchema.safeParse({ ...statement.data.result.extensions, success: statement.data.result.success, sessionId: record.sessionId });
    return parsed.success ? [parsed.data] : [];
  });
}
export function gapLabel(code: string) {
  const [level, criterion] = code.split(".");
  return criterion ? `${level.toUpperCase()}: ${ANALYTICS_GAP_LABELS[criterion] ?? criterion}` : (ANALYTICS_GAP_LABELS[code] ?? code);
}
