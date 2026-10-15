import "server-only";
import { assertActorRole } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { ACADEMIC_EXPORT_PAGE_SIZE, ACADEMIC_EXPORT_TTL_SECONDS } from "@/constants/academic-export";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { assembleAcademicEvidence } from "@/helpers/academic/snapshot";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { CurrentActor } from "@/types/auth";
import type { AcademicExportItem, AcademicExportPage, AcademicExportSnapshot } from "@/types/academic-export";

async function createAcademicExportSnapshot(actor: CurrentActor, range?: AnalyticsDateRange): Promise<AcademicExportSnapshot> {
  const normalized = range ?? parseAnalyticsDateRange({}, new Date());
  return exportRpc(actor, "create_academic_export_snapshot", {
    p_from: normalized.from ?? null, p_to_exclusive: normalized.toExclusive ?? null,
    p_ttl_seconds: ACADEMIC_EXPORT_TTL_SECONDS,
  });
}
async function readAcademicExportPage(actor: CurrentActor, input: { exportId: string; afterOrdinal: number; pageSize: number }): Promise<AcademicExportPage> {
  return exportRpc(actor, "read_academic_export_page", {
    p_export_id: input.exportId, p_after_ordinal: input.afterOrdinal, p_page_size: input.pageSize,
  });
}
export async function loadAcademicExport(actor: CurrentActor, range?: AnalyticsDateRange) {
  const snapshot = await createAcademicExportSnapshot(actor, range);
  try {
    const items: AcademicExportItem[] = [];
    let cursor = 0;
    for (;;) {
      const page = await readAcademicExportPage(actor, { exportId: snapshot.exportId, afterOrdinal: cursor, pageSize: ACADEMIC_EXPORT_PAGE_SIZE });
      validatePage(page, cursor, snapshot.totals.rows);
      items.push(...page.items);
      if (page.nextCursor === null) break;
      cursor = page.nextCursor;
    }
    return assembleAcademicEvidence(actor.tenant.id, snapshot, items);
  } finally {
    await releaseAcademicExportSnapshot(actor, snapshot.exportId);
  }
}
async function releaseAcademicExportSnapshot(actor: CurrentActor, exportId: string) {
  try {
    await exportRpc(actor, "release_academic_export_snapshot", { p_export_id: exportId });
  } catch {
    // The private snapshot expires through its TTL; cleanup must preserve the export outcome.
    console.error("Academic export snapshot cleanup failed");
  }
}
function validatePage(page: AcademicExportPage, cursor: number, total: number) {
  if (!Array.isArray(page.items) || page.items.length > ACADEMIC_EXPORT_PAGE_SIZE) throw new Error("Invalid academic export");
  page.items.forEach((item, index) => {
    if (item.ordinal !== cursor + index + 1 || item.ordinal > total) throw new Error("Incomplete academic export");
  });
  if (page.nextCursor !== null && (page.items.length === 0 || page.nextCursor !== cursor + page.items.length)) throw new Error("Invalid academic export cursor");
}
async function exportRpc<T>(actor: CurrentActor, name: string, input: Record<string, unknown>): Promise<T> {
  assertActorRole(actor, "admin");
  const { data, error } = await createAdminSupabaseClient().rpc(name, { ...input, p_tenant_id: actor.tenant.id, p_user_id: actor.user.id });
  if (error || data === null) throw new Error("Academic export unavailable");
  return data as T;
}
