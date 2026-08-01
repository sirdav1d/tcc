import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/lib/auth/current-user";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

const payload = {
  salesFramework: "SPIN Selling",
  idealCustomerProfile: "Empresas SaaS B2B com 10 a 50 SDRs",
  productPainPoints: ["Rampagem lenta", "Baixa padronização"],
  commonObjections: ["Sem budget", "Ja treinamos internamente"],
  averageTicket: 42000,
  market: "SaaS B2B",
  decisionCriteria: ["ROI", "segurança", "tempo de implantação"],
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
  updated_at: "2026-06-29T00:00:00.000Z",
};

describe("tenant config store", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/clients");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("creates tenant_config when the authenticated tenant has no previous row", async () => {
    const supabase = createSupabaseMock({ previousRow: null });
    mockSupabaseClient(supabase.client);

    const { updateTenantConfig } = await import("@/lib/supabase/store");
    const result = await updateTenantConfig(actor, payload);

    expect(result).toMatchObject({
      auditId: "audit-1",
      mode: "persisted",
      config: {
        tenantId: demoTenant.id,
        salesFramework: payload.salesFramework,
      },
    });
    expect(supabase.upsertRow).toMatchObject({
      tenant_id: demoTenant.id,
      sales_framework: payload.salesFramework,
    });
    expect(supabase.auditRow).toMatchObject({
      tenant_id: demoTenant.id,
      user_id: demoUsers[0].id,
      previous_config: null,
    });
    expect(supabase.auditRow?.next_config).toMatchObject({
      tenantId: demoTenant.id,
      salesFramework: payload.salesFramework,
    });
  });

  it("fails the persisted update when audit history is not recorded", async () => {
    const supabase = createSupabaseMock({
      previousRow: persistedRow,
      auditError: { message: "audit insert failed" },
    });
    mockSupabaseClient(supabase.client);

    const { updateTenantConfig } = await import("@/lib/supabase/store");

    await expect(updateTenantConfig(actor, payload)).rejects.toThrow("audit insert failed");
  });
});

function mockSupabaseClient(client: unknown) {
  vi.doMock("@/lib/supabase/clients", () => ({
    createServerSupabaseClient: vi.fn().mockResolvedValue(client),
    hasSupabasePublicEnv: vi.fn(() => true),
  }));
}

function createSupabaseMock({
  previousRow,
  previousError = null,
  upsertError = null,
  auditError = null,
}: {
  previousRow: typeof persistedRow | null;
  previousError?: { message: string } | null;
  upsertError?: { message: string } | null;
  auditError?: { message: string } | null;
}) {
  const state: {
    upsertRow: Record<string, unknown> | null;
    auditRow: Record<string, unknown> | null;
  } = {
    upsertRow: null,
    auditRow: null,
  };

  const previousBuilder = {
    select: vi.fn(() => previousBuilder),
    eq: vi.fn(() => previousBuilder),
    maybeSingle: vi.fn().mockResolvedValue({ data: previousRow, error: previousError }),
  };
  const upsertBuilder = {
    upsert: vi.fn((row: Record<string, unknown>) => {
      state.upsertRow = row;
      return upsertBuilder;
    }),
    select: vi.fn(() => upsertBuilder),
    single: vi.fn().mockResolvedValue({ data: persistedRow, error: upsertError }),
  };
  const auditBuilder = {
    insert: vi.fn((row: Record<string, unknown>) => {
      state.auditRow = row;
      return auditBuilder;
    }),
    select: vi.fn(() => auditBuilder),
    maybeSingle: vi.fn().mockResolvedValue({
      data: auditError ? null : { id: "audit-1" },
      error: auditError,
    }),
  };
  const tenantConfigBuilders = [previousBuilder, upsertBuilder];
  const client = {
    from: vi.fn((table: string) => {
      if (table === "tenant_config") {
        const builder = tenantConfigBuilders.shift();
        if (!builder) throw new Error("tenant_config mock exhausted");
        return builder;
      }

      if (table === "tenant_config_audit") {
        return auditBuilder;
      }

      throw new Error(`Unexpected table ${table}`);
    }),
  };

  return {
    client,
    get upsertRow() {
      return state.upsertRow;
    },
    get auditRow() {
      return state.auditRow;
    },
  };
}
