import { assertActorRole } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { demoAnalytics } from "@/constants/demo";
import { createDemoTelemetry } from "@/helpers/demo";
import { buildAcademicEvidenceExport } from "@/helpers/academic/export";
import type { AcademicEvidenceExport } from "@/types/academic-export";
import { loadAcademicExport } from "@/lib/supabase/academic-export-store";
import { ACADEMIC_EXPORT_SCHEMA_VERSION } from "@/constants/academic-export";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { gapLabel } from "@/helpers/analytics/assessments";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { CurrentActor } from "@/types/auth";
import { hasSupabasePublicEnv } from "@/lib/supabase/clients";
import type { AnalyticsSnapshot } from "@/types/domain";

export async function getAnalyticsForActor(actor: CurrentActor, range?: AnalyticsDateRange): Promise<AnalyticsSnapshot> {
  if (actor.demoMode || !hasSupabasePublicEnv()) return demoAnalytics;
  assertActorRole(actor, "admin");
  const normalized = range ?? parseAnalyticsDateRange({}, new Date());
  const { data, error } = await createAdminSupabaseClient().rpc("tenant_analytics_snapshot", {
    p_tenant_id: actor.tenant.id, p_user_id: actor.user.id,
    p_from: normalized.from ?? null,
    p_to_exclusive: normalized.toExclusive ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Analytics snapshot unavailable");
  const snapshot = data as AnalyticsSnapshot;
  return { ...snapshot, gaps: snapshot.gaps.map((gap) => ({ ...gap, label: gapLabel(gap.code!) })) };
}

export async function getAcademicEvidenceForActor(actor: CurrentActor, range?: AnalyticsDateRange): Promise<AcademicEvidenceExport> {
  assertActorRole(actor, "admin");
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    const demoTelemetry = createDemoTelemetry(Date.now());
    return buildAcademicEvidenceExport({
      schemaVersion: ACADEMIC_EXPORT_SCHEMA_VERSION,
      totals: { telemetry: demoTelemetry.length, aiUsage: 0, journeys: 0, sessions: 0, tamResponses: 0, rows: demoTelemetry.length, tokens: 0 },
      tenantId: actor.tenant.id,
      generatedAt: new Date().toISOString(),
      telemetry: demoTelemetry.map((record) => ({ ...record, tenantId: actor.tenant.id })),
      aiUsage: [], journeys: [], sessions: [], tamResponses: [],
    });
  }
  return loadAcademicExport(actor, range);
}
