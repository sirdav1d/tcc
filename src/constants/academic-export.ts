export const ACADEMIC_EXPORT_PAGE_SIZE = 500;
export const ACADEMIC_EXPORT_TTL_SECONDS = 3_600;
export const ACADEMIC_EXPORT_SCHEMA_VERSION = "academic-v2";
// Mirrored at the SQL staging boundary; never accept arbitrary nested values.
export const ACADEMIC_XAPI_EXTENSION_FIELDS: Record<string, "string" | "number" | "boolean" | "strings"> = {
  technique: "string", ruleVersion: "string", evidenceVersion: "string", terminalOutcome: "string",
  turnId: "string", sourceTurnId: "string", field: "string", attemptSeed: "string", persona: "string",
  personaMood: "string", personaDisc: "string", bossTitle: "string", methodology: "string", flashcardId: "string",
  aiFallbackReason: "string", applicableCriteria: "strings", failureCodes: "strings", evidenceIds: "strings", aiFailureModels: "strings",
  levelId: "number", messageCount: "number", activeElapsedMs: "number", promptTokens: "number", completionTokens: "number",
  totalTokens: "number", estimatedCostUsd: "number", ttfbMs: "number", modelLatencyMs: "number", crmVersion: "number",
  valueLength: "number", flashcardsReviewed: "number", matchScore: "number", matchTotal: "number",
  required: "boolean", completed: "boolean", rawValueStoredInTelemetry: "boolean", crmPracticed: "boolean", assessmentAiUsed: "boolean",
};
