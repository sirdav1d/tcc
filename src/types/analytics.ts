import type { TelemetryRecord } from "@/types/domain";
export type AnalyticsDateRange = {
  period?: string;
  from?: string; toExclusive?: string;
  fromDate?: string; toDateInclusive?: string;
  label: string; query: string;
};
export type AnalyticsSources = {
  telemetry: TelemetryRecord[];
  aiUsage: Array<{
    id?: string; createdAt?: string; relatedSessionId?: string | null; evidenceVersion?: string;
    sessionId: string | null;
    provider: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    estimatedCostUsd: number | null;
    ttfbMs: number | null;
  }>;
  journeys: Array<{
    userId: string;
    currentLevel: number;
    completedLevels: unknown;
  }>;
  sessions: Array<{
    id?: string; schemaVersion?: number;
    userId: string;
    levelId: number;
    phase: string;
    status: string;
    activeElapsedMs: number;
    attemptSeed?: string | null;
    personaContext?: unknown;
    leadOpening?: string | null;
    completedAt: string | null;
    startedAt: string;
  }>;
};


export type TelemetrySourceRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  session_id: string | null;
  xapi_statement: unknown;
  created_at: string;
};

export type AiUsageSourceRow = {
  id?: string; created_at?: string; evidence_version?: string;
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
  id?: string; schema_version?: number;
  user_id: string;
  level_id: number;
  phase: string;
  status: string;
  active_elapsed_ms: number;
  attempt_seed?: string | null;
  persona_context?: unknown;
  lead_opening?: string | null;
  completed_at: string | null;
  started_at: string;
};



export type AnalyticsSourceRows = {
  telemetry: TelemetrySourceRow[];
  aiUsage: AiUsageSourceRow[];
  journeys: JourneySourceRow[];
  sessions: SessionSourceRow[];
};
