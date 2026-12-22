import type { AnalyticsSources, AnalyticsSourceRows, TelemetrySourceRow, AiUsageSourceRow, JourneySourceRow, SessionSourceRow } from "@/types/analytics";
import type { TelemetryRecord } from "@/types/domain";
import { projectAcademicXapi } from "@/helpers/academic/xapi-projection";
export function mapAnalyticsSourceRows(rows: AnalyticsSourceRows): AnalyticsSources {
  return {
    telemetry: rows.telemetry.map(mapTelemetryRow),
    aiUsage: rows.aiUsage.filter((row) => row.provider !== "accounting-marker").map(mapAiUsageRow),
    journeys: rows.journeys.map(mapJourneyRow),
    sessions: rows.sessions.map(mapSessionRow),
  };
}

function mapTelemetryRow(row: TelemetrySourceRow): TelemetryRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id ?? "",
    sessionId: row.session_id ?? "",
    xapiStatement: projectAcademicXapi(row),
    createdAt: row.created_at,
  };
}

function mapAiUsageRow(row: AiUsageSourceRow) {
  return {
    ...(row.id ? { id: row.id, createdAt: row.created_at, relatedSessionId: row.related_session_id, evidenceVersion: row.evidence_version } : {}),
    sessionId: row.related_session_id ?? row.session_id,
    provider: row.provider,
    model: row.model,
    promptTokens: row.prompt_tokens,
    completionTokens: row.completion_tokens,
    estimatedCostUsd: row.estimated_cost_usd === null ? null : Number(row.estimated_cost_usd),
    ttfbMs: row.ttfb_ms,
  };
}

function mapJourneyRow(row: JourneySourceRow) {
  return {
    userId: row.user_id,
    currentLevel: row.current_level,
    completedLevels: row.completed_levels,
  };
}

function mapSessionRow(row: SessionSourceRow) {
  return {
    ...(row.id ? { id: row.id, schemaVersion: row.schema_version } : {}),
    userId: row.user_id,
    levelId: row.level_id,
    phase: row.phase,
    status: row.status,
    activeElapsedMs: row.active_elapsed_ms,
    attemptSeed: row.attempt_seed,
    personaContext: row.persona_context,
    ...(row.lead_opening !== undefined ? { leadOpening: row.lead_opening } : {}),
    completedAt: row.completed_at,
    startedAt: row.started_at,
  };
}
