import { afterEach, describe, expect, it, vi } from "vitest";
import { demoAnalytics, demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/types/auth";
import type { AnalyticsDateRange } from "@/types/analytics";
import { emptyAnalytics } from "@/helpers/analytics/snapshot";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

const range: AnalyticsDateRange = {
  from: "2026-08-01T00:00:00.000Z",
  toExclusive: "2026-08-12T00:00:00.000Z",
  label: "Período",
  query: "from=2026-08-01&to=2026-08-11",
};

describe("Supabase analytics store", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/clients");
    vi.doUnmock("@/lib/supabase/admin-client");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("reads the complete aggregated snapshot and binds the authenticated admin identity", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { ...emptyAnalytics, aiTokensUsed: 18030 }, error: null });
    const { getAnalyticsForActor } = await mockAnalyticsRpc(rpc);
    const result = await getAnalyticsForActor(actor, { ...range, toExclusive: "2026-08-12T03:00:00.000Z" });
    expect(result.aiTokensUsed).toBe(18030);
    expect(rpc).toHaveBeenCalledWith("tenant_analytics_snapshot", {
      p_tenant_id: actor.tenant.id, p_user_id: actor.user.id,
      p_from: range.from, p_to_exclusive: "2026-08-12T03:00:00.000Z",
    });
  });

  it("rejects SDR access before issuing an aggregate RPC", async () => {
    const rpc = vi.fn();
    const { getAnalyticsForActor } = await mockAnalyticsRpc(rpc);
    await expect(getAnalyticsForActor({ ...actor, user: { ...actor.user, role: "sdr" } }, range)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not silently fall back to truncated analytics if the aggregate RPC fails", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "aggregate denied" } });
    const { getAnalyticsForActor } = await mockAnalyticsRpc(rpc);
    await expect(getAnalyticsForActor(actor, range)).rejects.toThrow("aggregate denied");
  });

  it("uses static demo analytics and evidence without touching the database", async () => {
    const from = vi.fn();
    vi.doMock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ from }) }));
    vi.doMock("@/lib/supabase/clients", () => ({ hasSupabasePublicEnv: () => false }));
    const { getAnalyticsForActor, getAcademicEvidenceForActor } = await import(
      "@/lib/supabase/analytics-store"
    );

    await expect(getAnalyticsForActor(actor)).resolves.toEqual(demoAnalytics);
    await expect(getAcademicEvidenceForActor(actor)).resolves.toMatchObject({
      tenantId: actor.tenant.id,
      aiUsage: [],
      tamResponses: [],
    });
    expect(from).not.toHaveBeenCalled();
  });
});

async function mockAnalyticsRpc(rpc: ReturnType<typeof vi.fn>) {
  vi.doMock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
  vi.doMock("@/lib/supabase/clients", () => ({ hasSupabasePublicEnv: () => true }));
  return import("@/lib/supabase/analytics-store");
}
