import { ACADEMIC_XAPI_EXTENSION_FIELDS } from "@/constants/academic-export";
import type { TelemetrySourceRow } from "@/types/analytics";
type FieldKind = "string" | "number" | "boolean" | "strings";
export function projectAcademicXapi(row: TelemetrySourceRow) {
  const statement = object(row.xapi_statement);
  const result = object(statement.result);
  const context = object(statement.context);
  return {
    actor: { id: row.user_id }, verb: fields(statement.verb, { id: "string" }), object: fields(statement.object, { id: "string" }),
    ...fields(statement, { timestamp: "string" }),
    context: { extensions: { ...fields(context.extensions, { levelId: "number", phase: "string", schemaVersion: "string" }),
      tenantId: row.tenant_id, userId: row.user_id, sessionId: row.session_id } },
    result: { ...fields(result, { success: "boolean" }), score: fields(result.score, { scaled: "number", raw: "number" }),
      extensions: { ...fields(result.extensions, ACADEMIC_XAPI_EXTENSION_FIELDS), sessionId: row.session_id } },
  };
}
function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function fields(value: unknown, allowed: Record<string, FieldKind>) {
  return Object.fromEntries(Object.entries(object(value)).filter(([key, item]) => Object.hasOwn(allowed, key) && matches(item, allowed[key])));
}
function matches(value: unknown, kind: FieldKind) {
  if (value === null) return true;
  if (kind === "strings") return Array.isArray(value) && value.every(item => typeof item === "string");
  return typeof value === kind;
}
