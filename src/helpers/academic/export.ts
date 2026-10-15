import type { AcademicEvidenceExport } from "@/types/academic-export";
import type { TelemetryRecord } from "@/types/domain";



const CSV_COLUMNS = [
  "source_type",
  "tenant_id",
  "user_id",
  "session_id",
  "level_id",
  "phase",
  "event_id",
  "verb_id",
  "object_id",
  "success",
  "score",
  "technique",
  "patience",
  "patience_delta",
  "ai_provider",
  "ai_model",
  "prompt_tokens",
  "completion_tokens",
  "total_tokens",
  "estimated_cost_usd",
  "ttfb_ms",
  "model_latency_ms",
  "crm_field",
  "crm_required",
  "attempt_seed",
  "persona_name",
  "persona_mood",
  "boss_title",
  "tam_perceived_usefulness",
  "tam_perceived_ease_of_use",
  "tam_behavioral_intention",
  "created_at",
  "source_id",
  "evidence_version",
  "provenance",
  "related_session_id",
] as const;

export function buildAcademicEvidenceExport(input: AcademicEvidenceExport) {
  return input;
}

export function academicEvidenceToCsv(input: AcademicEvidenceExport) {
  const rows = [
    CSV_COLUMNS.join(","),
    ...input.telemetry.map((record) => rowToCsv(flattenTelemetryRecord(record))),
    ...input.aiUsage.map((row) =>
      rowToCsv({
        source_type: "ai_usage",
        source_id: row.id,
        evidence_version: row.evidenceVersion,
        provenance: "ai_usage",
        related_session_id: row.relatedSessionId,
        created_at: row.createdAt,
        tenant_id: input.tenantId,
        session_id: row.sessionId ?? "",
        ai_provider: row.provider,
        ai_model: row.model,
        prompt_tokens: row.promptTokens,
        completion_tokens: row.completionTokens,
        total_tokens: row.promptTokens + row.completionTokens,
        estimated_cost_usd: row.estimatedCostUsd,
        ttfb_ms: row.ttfbMs ?? "",
      })
    ),
    ...input.sessions.map((session) =>
      rowToCsv({
        source_type: "simulation_session",
        source_id: session.id,
        session_id: session.id,
        evidence_version: session.schemaVersion,
        provenance: "simulation_sessions",
        tenant_id: input.tenantId,
        user_id: session.userId,
        level_id: session.levelId,
        phase: session.phase,
        patience: session.patienceCurrent,
        success: session.status === "completed",
        attempt_seed: session.attemptSeed ?? "",
        ...flattenPersonaContext(session.personaContext),
        created_at: session.completedAt ?? session.startedAt,
      })
    ),
    ...input.journeys.map((journey) =>
      rowToCsv({
        source_type: "user_journey",
        source_id: journey.userId,
        provenance: "user_journey:current-at-snapshot",
        tenant_id: input.tenantId,
        user_id: journey.userId,
        level_id: journey.currentLevel,
      })
    ),
    ...input.tamResponses.map((response) =>
      rowToCsv({
        source_type: "tam_response",
        source_id: response.id,
        provenance: "tam_responses",
        tenant_id: response.tenantId,
        user_id: response.userId ?? "",
        event_id: response.id,
        tam_perceived_usefulness: response.perceivedUsefulness,
        tam_perceived_ease_of_use: response.perceivedEaseOfUse,
        tam_behavioral_intention: response.behavioralIntention,
        created_at: response.createdAt,
      })
    ),
  ];

  return `${rows.join("\n")}\n`;
}

function flattenTelemetryRecord(record: TelemetryRecord) {
  const statement = record.xapiStatement as {
    verb?: { id?: string };
    object?: { id?: string };
    result?: {
      success?: boolean;
      score?: { scaled?: number; raw?: number };
      extensions?: Record<string, unknown>;
    };
    context?: {
      extensions?: {
        tenantId?: string;
        userId?: string;
        sessionId?: string;
        levelId?: number;
        phase?: string;
      };
    };
    timestamp?: string;
  };
  const result = statement.result ?? {};
  const score = result.score ?? {};
  const extensions = result.extensions ?? {};
  const context = statement.context?.extensions ?? {};

  return {
    source_type: "telemetry_xapi",
    source_id: record.id,
    evidence_version: stringExtension(extensions.ruleVersion) || "legacy-unversioned",
    provenance: "telemetry_xapi",
    tenant_id: record.tenantId,
    user_id: record.userId,
    session_id: record.sessionId,
    level_id: definedOr(context.levelId, ""),
    phase: definedOr(context.phase, ""),
    event_id: record.id,
    verb_id: definedOr(statement.verb?.id, ""),
    object_id: definedOr(statement.object?.id, ""),
    success: definedOr(result.success, ""),
    score: definedOr(score.scaled, definedOr(score.raw, "")),
    technique: stringExtension(extensions.technique),
    patience: numberExtension(extensions.patience),
    patience_delta: numberExtension(extensions.patienceDelta),
    prompt_tokens: numberExtension(extensions.promptTokens),
    completion_tokens: numberExtension(extensions.completionTokens),
    total_tokens: numberExtension(extensions.totalTokens),
    estimated_cost_usd: numberExtension(extensions.estimatedCostUsd),
    ttfb_ms: numberExtension(extensions.ttfbMs),
    model_latency_ms: numberExtension(extensions.modelLatencyMs),
    crm_field: stringExtension(extensions.field),
    crm_required: booleanExtension(extensions.required),
    attempt_seed: stringExtension(extensions.attemptSeed),
    persona_name: stringExtension(extensions.persona),
    persona_mood: stringExtension(extensions.personaMood),
    boss_title: stringExtension(extensions.bossTitle),
    created_at: definedOr(statement.timestamp, record.createdAt),
  };
}

function flattenPersonaContext(value: unknown) {
  const context = value as {
    attemptSeed?: unknown;
    persona?: { name?: unknown; mood?: unknown };
    bossContext?: { title?: unknown };
  };

  if (typeof context !== "object" || context === null) {
    return {};
  }

  return {
    attempt_seed: stringExtension(context.attemptSeed),
    persona_name: stringExtension(context.persona?.name),
    persona_mood: stringExtension(context.persona?.mood),
    boss_title: stringExtension(context.bossContext?.title),
  };
}

function rowToCsv(row: Partial<Record<(typeof CSV_COLUMNS)[number], unknown>>) {
  return CSV_COLUMNS.map((column) => escapeCsv(row[column] ?? "")).join(",");
}

function escapeCsv(value: unknown) {
  const raw = String(value);
  const stringValue = typeof value === "string" && /^[\s\u0000-\u001f]*[=+@-]/.test(raw) ? `'${raw}` : raw;
  if (!/[",\n\r]/.test(stringValue)) {
    return stringValue;
  }

  return `"${stringValue.replaceAll("\"", "\"\"")}"`;
}

function stringExtension(value: unknown) {
  return typeof value === "string" ? value : "";
}

function numberExtension(value: unknown) {
  return typeof value === "number" ? value : "";
}

function booleanExtension(value: unknown) {
  return typeof value === "boolean" ? value : "";
}

function definedOr<T, F>(value: T | undefined, fallback: F): T | F {
  return value === undefined ? fallback : value;
}
