import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/types/auth";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

const payload = {
  salesFramework: "BANT" as const,
  idealCustomerProfile: "Empresas SaaS B2B com 10 a 50 SDRs",
  productPainPoints: ["Rampagem lenta", "Baixa padronização"],
  commonObjections: ["Sem budget", "Ja treinamos internamente"],
  averageTicket: 42000,
  market: "SaaS B2B",
  decisionCriteria: ["ROI", "segurança", "tempo de implantação"],
  icpCriteria: { segments: ["B2B" as const], size: null, redFlags: [] },
  offerConditions: [] as string[],
};

const persistedRow = {
  id: demoTenantConfig.id,
  tenant_id: demoTenant.id,
  sales_framework: payload.salesFramework,
  ideal_customer_profile: payload.idealCustomerProfile,
  product_pain_points: payload.productPainPoints,
  common_objections: payload.commonObjections,
  average_ticket: payload.averageTicket,
  market: payload.market,
  decision_criteria: payload.decisionCriteria,
  icp_criteria: payload.icpCriteria,
  offer_conditions: payload.offerConditions,
  updated_at: "2026-06-29T00:00:00.000Z",
};

describe("tenant config store", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/admin-client");
    vi.doUnmock("@/lib/supabase/clients");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("clears every commercial field with one admin-scoped, audited RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ config: { ...persistedRow, market: "", ideal_customer_profile: "", product_pain_points: [], common_objections: [], average_ticket: 0, decision_criteria: [], icp_criteria: null }, audit_id: "clear-audit" }],
      error: null,
    });
    mockAdminClient({ rpc });
    const { clearTenantConfig } = await import("@/lib/supabase/mutation-store");
    expect(await clearTenantConfig(actor)).toEqual({ mode: "persisted", auditId: "clear-audit" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_tenant_config_with_audit", {
      p_tenant_id: actor.tenant.id,
      p_user_id: actor.supabaseUserId,
      p_config: { sales_framework: "BANT", ideal_customer_profile: "", product_pain_points: [], common_objections: [], average_ticket: 0, market: "", decision_criteria: [], icp_criteria: null, offer_conditions: [] },
    });
  });

  it("retains a deletion failure instead of pretending the context was cleared", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "atomic clear failed" } });
    mockAdminClient({ rpc });
    const { clearTenantConfig } = await import("@/lib/supabase/mutation-store");
    await expect(clearTenantConfig(actor)).rejects.toThrow("atomic clear failed");
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("only previews deletion in demo mode without touching the database", async () => {
    const rpc = vi.fn();
    mockAdminClient({ rpc });
    const { clearTenantConfig } = await import("@/lib/supabase/mutation-store");
    expect(await clearTenantConfig({ ...actor, demoMode: true })).toEqual({ mode: "demo", auditId: null });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("persists the config and its audit in one administrative RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ config: persistedRow, audit_id: "audit-1" }],
      error: null,
    });
    mockAdminClient({ rpc });

    const { updateTenantConfig } = await import("@/lib/supabase/store");
    const result = await updateTenantConfig(actor, payload);

    expect(result).toMatchObject({
      auditId: "audit-1",
      mode: "persisted",
      config: { tenantId: demoTenant.id, salesFramework: payload.salesFramework },
    });
    expect(rpc).toHaveBeenCalledWith("save_tenant_config_with_audit", {
      p_tenant_id: demoTenant.id,
      p_user_id: demoUsers[0].id,
      p_config: {
        sales_framework: payload.salesFramework,
        ideal_customer_profile: payload.idealCustomerProfile,
        product_pain_points: payload.productPainPoints,
        common_objections: payload.commonObjections,
        average_ticket: payload.averageTicket,
        market: payload.market,
        decision_criteria: payload.decisionCriteria,
        icp_criteria: payload.icpCriteria,
        offer_conditions: payload.offerConditions,
      },
    });
  });

  it("surfaces the atomic RPC failure without attempting a partial audit write", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "atomic write failed" },
    });
    mockAdminClient({ rpc });

    const { updateTenantConfig } = await import("@/lib/supabase/store");

    await expect(updateTenantConfig(actor, payload)).rejects.toThrow("atomic write failed");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

function mockAdminClient(client: { rpc: ReturnType<typeof vi.fn> }) {
  vi.doMock("@/lib/supabase/admin-client", () => ({
    createAdminSupabaseClient: vi.fn(() => client),
  }));
  vi.doMock("@/lib/supabase/clients", () => ({
    hasSupabasePublicEnv: vi.fn(() => true),
  }));
}
