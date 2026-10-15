import { demoAnalytics, demoTelemetry } from "@/constants/demo";
import {
  buildAcademicEvidenceExport,
  type AcademicEvidenceExport,
} from "@/helpers/academic/export";
import {
  mapAnalyticsSourceRows,
  type AiUsageSourceRow,
  type JourneySourceRow,
  type SessionSourceRow,
  type TelemetrySourceRow,
} from "@/helpers/analytics/source-rows";
import { buildLiveAnalyticsSnapshot, emptyAnalytics } from "@/helpers/analytics/snapshot";
import type { AnalyticsDateRange } from "@/helpers/analytics/filters";
import { assertActorRole, type CurrentActor } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient, hasSupabasePublicEnv } from "@/lib/supabase/clients";
import type { AnalyticsSnapshot } from "@/types/domain";

export async function getAnalyticsForActor(actor: CurrentActor, range?: AnalyticsDateRange): Promise<AnalyticsSnapshot> {
  if (actor.demoMode || !hasSupabasePublicEnv()) return demoAnalytics;
  const rows = await loadTenantRows(actor.tenant.id, range, 500, false);
  return buildLiveAnalyticsSnapshot(mapAnalyticsSourceRows(rows), emptyAnalytics);
}

export async function getAcademicEvidenceForActor(actor: CurrentActor, range?: AnalyticsDateRange): Promise<AcademicEvidenceExport> {
  assertActorRole(actor, "admin");
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return buildAcademicEvidenceExport({
      tenantId: actor.tenant.id,
      generatedAt: new Date().toISOString(),
      telemetry: demoTelemetry.map((record) => ({ ...record, tenantId: actor.tenant.id })),
      aiUsage: [], journeys: [], sessions: [],
    });
  }
  const rows = await loadTenantRows(actor.tenant.id, range, 2000, true);
  return buildAcademicEvidenceExport({
    tenantId: actor.tenant.id,
    generatedAt: new Date().toISOString(),
    ...mapAnalyticsSourceRows(rows),
  });
}

async function loadTenantRows(
  tenantId: string,
  range: AnalyticsDateRange | undefined,
  limit: number,
  includeAcademicEvidence: boolean
) {
  const supabase = await createServerSupabaseClient();
  const telemetry = queryTenantRows<TelemetrySourceRow>(
    supabase,
    "telemetry_xapi",
    "id, tenant_id, user_id, session_id, xapi_statement, created_at",
    tenantId,
    "created_at",
    range,
    limit
  );
  const aiUsage = queryTenantRows<AiUsageSourceRow>(
    supabase,
    "ai_usage",
    "session_id, provider, model, prompt_tokens, completion_tokens, estimated_cost_usd, ttfb_ms",
    tenantId,
    "created_at",
    range,
    limit
  );
  const sessionColumns = "user_id, level_id, phase, status, patience_current, completed_at, started_at";
  const sessions = queryTenantRows<SessionSourceRow>(
    includeAcademicEvidence ? createAdminSupabaseClient() : supabase,
    "simulation_sessions",
    includeAcademicEvidence ? `${sessionColumns}, attempt_seed, persona_context` : sessionColumns,
    tenantId,
    "started_at",
    range,
    limit
  );
  const [telemetryResult, aiUsageResult, journeys, sessionsResult] = await Promise.all([
    telemetry, aiUsage,
    supabase
      .from("user_journey")
      .select("user_id, current_level, completed_levels")
      .eq("tenant_id", tenantId)
      .returns<JourneySourceRow[]>(),
    sessions,
  ]);
  for (const result of [telemetryResult, aiUsageResult, journeys, sessionsResult]) {
    if (result.error) throw new Error(result.error.message);
  }
  return {
    telemetry: telemetryResult.data ?? [], aiUsage: aiUsageResult.data ?? [],
    journeys: journeys.data ?? [], sessions: sessionsResult.data ?? [],
  };
}

function queryTenantRows<T>(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  table: "telemetry_xapi" | "ai_usage" | "simulation_sessions",
  columns: string,
  tenantId: string,
  dateColumn: string,
  range: AnalyticsDateRange | undefined,
  limit: number
) {
  const query = supabase
    .from(table)
    .select(columns)
    .eq("tenant_id", tenantId)
    .order(dateColumn, { ascending: false })
    .limit(limit);

  return withDateRange(query, dateColumn, range).returns<T[]>();
}

function withDateRange<
  T extends {
    gte: (column: string, value: string) => T;
    lte: (column: string, value: string) => T;
  },
>(query: T, column: string, range: AnalyticsDateRange | undefined) {
  let next = query;

  if (range?.from) next = next.gte(column, range.from);
  if (range?.to) next = next.lte(column, range.to);

  return next;
}
