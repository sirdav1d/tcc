import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor } from "./support/actors";
import { getPersonalAiUsageReport, updatePersonalAiTokenLimit } from "@/lib/supabase/ai-usage-report";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
const actor = buildAdminActor();
const report = {
  period: { start: "2026-09-01T03:00:00Z", end: "2026-10-01T03:00:00Z", renewsAt: "2026-10-01T03:00:00Z" },
  monthlyTokenLimit: 100, totalTokens: 150, remainingTokens: 0, estimatedCostUsd: null, hasUnknownCosts: true,
  ttfbP95Ms: null, daily: [{ date: "2026-09-06", tokens: 150 }], records: [], totalRecords: 21,
  page: 2, pageSize: 20, pendingAttempts: 1, activeAttempts: 0,
};
beforeEach(() => { vi.clearAllMocks(); rpc.mockResolvedValue({ data: report, error: null }); });

describe("personal AI report boundary", () => {
  it("requests a bounded page for the authenticated user and preserves unknown cost/pending state", async () => {
    expect(await getPersonalAiUsageReport(actor, 2)).toEqual(report);
    expect(rpc).toHaveBeenCalledWith("personal_ai_usage_report", { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_page: 2, p_page_size: 20 });
  });
  it.each([null, {}, { ...report, totalTokens: undefined }])("fails rather than displaying unavailable usage as zero", async (data) => {
    rpc.mockResolvedValueOnce({ data, error: null });
    await expect(getPersonalAiUsageReport(actor)).rejects.toThrow();
  });
  it.each([null, 0, 25, 200])("writes only the personal limit for %s without replacing usage", async (limit) => {
    await updatePersonalAiTokenLimit(actor, limit);
    expect(rpc.mock.calls).toEqual([["update_personal_ai_limit", { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id, p_limit: limit }]]);
  });
  it.each([-1, 1.5, Number.NaN, 2_147_483_648])("rejects invalid limits before persistence: %s", async (limit) => {
    await expect(updatePersonalAiTokenLimit(actor, limit)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("rejects inconsistent actor identity and tenant ownership", async () => {
    await expect(getPersonalAiUsageReport({ ...actor, supabaseUserId: "someone-else" })).rejects.toThrow();
    await expect(updatePersonalAiTokenLimit({ ...actor, tenant: { ...actor.tenant, id: "another-tenant" } }, null)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
});
