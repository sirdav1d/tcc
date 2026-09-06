import type { AnalyticsSources } from "@/helpers/analytics/snapshot";
import type { TelemetryRecord } from "@/types/domain";

export type TelemetrySourceRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  session_id: string | null;
  xapi_statement: unknown;
  created_at: string;
};

export type AiUsageSourceRow = {
  session_id: string | null;
  related_session_id?: string | null;
  provider: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number | string | null;
  ttfb_ms: number | null;
};

export type JourneySourceRow = {
  user_id: string;
  current_level: number;
  completed_levels: unknown;
};

export type SessionSourceRow = {
  user_id: string;
  level_id: number;
  phase: string;
  status: string;
  patience_current: number;
  attempt_seed: string | null;
  persona_context: unknown;
  completed_at: string | null;
  started_at: string;
};

export type TamSourceRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  perceived_usefulness: number;
  perceived_ease_of_use: number;
  behavioral_intention: number;
  comments: string | null;
  created_at: string;
};

export type TamExportRow = {
  id: string;
  tenantId: string;
  userId: string | null;
  perceivedUsefulness: number;
  perceivedEaseOfUse: number;
  behavioralIntention: number;
  comments: string | null;
  createdAt: string;
};

export type AnalyticsSourceRows = {
  telemetry: TelemetrySourceRow[];
  aiUsage: AiUsageSourceRow[];
  journeys: JourneySourceRow[];
  sessions: SessionSourceRow[];
};

export function mapAnalyticsSourceRows(rows: AnalyticsSourceRows): AnalyticsSources {
  return {
    telemetry: rows.telemetry.map(mapTelemetryRow),
    aiUsage: rows.aiUsage.filter((row) => row.provider !== "accounting-marker").map(mapAiUsageRow),
    journeys: rows.journeys.map(mapJourneyRow),
    sessions: rows.sessions.map(mapSessionRow),
  };
}

export function mapTamSourceRows(rows: TamSourceRow[]): TamExportRow[] {
  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    perceivedUsefulness: row.perceived_usefulness,
    perceivedEaseOfUse: row.perceived_ease_of_use,
    behavioralIntention: row.behavioral_intention,
    comments: row.comments,
    createdAt: row.created_at,
  }));
}

function mapTelemetryRow(row: TelemetrySourceRow): TelemetryRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id ?? "",
    sessionId: row.session_id ?? "",
    xapiStatement: row.xapi_statement,
    createdAt: row.created_at,
  };
}

function mapAiUsageRow(row: AiUsageSourceRow) {
  return {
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
    userId: row.user_id,
    levelId: row.level_id,
    phase: row.phase,
    status: row.status,
    patienceCurrent: row.patience_current,
    attemptSeed: row.attempt_seed,
    personaContext: row.persona_context,
    completedAt: row.completed_at,
    startedAt: row.started_at,
  };
}
