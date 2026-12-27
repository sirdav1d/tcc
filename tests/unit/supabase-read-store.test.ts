import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/types/auth";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

const journeyRow = {
  id: "journey-1",
  user_id: actor.user.id,
  current_level: 2,
  phase: "simulation" as const,
  boss_fights_unlocked: { discovery: true },
  recovery_wins_needed: 1,
  consecutive_simulation_wins: 2,
  completed_levels: [0, "1", 8, "invalid"],
};

describe("Supabase read store", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/admin-client");
    vi.doUnmock("@/lib/supabase/clients");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("returns tenant configuration read through the actor tenant scope", async () => {
    const tenantConfig = createQuery({
      data: {
        id: "config-1",
        tenant_id: actor.tenant.id,
        sales_framework: "SPIN",
        ideal_customer_profile: "SaaS B2B",
        product_pain_points: ["Rampa", 7],
        common_objections: ["Preço"],
        average_ticket: "42000",
        market: "Tecnologia",
        decision_criteria: ["ROI"],
        icp_criteria: { segments: ["B2C"], size: null, redFlags: [] },
        updated_at: "2026-08-11T00:00:00.000Z",
      },
      error: null,
    });
    mockReadClients({ tenant_config: tenantConfig });

    const { getTenantConfig } = await import("@/lib/supabase/read-store");
    const config = await getTenantConfig(actor);

    expect(config).toMatchObject({
      tenantId: actor.tenant.id,
      salesFramework: "BANT",
      averageTicket: 42000,
      productPainPoints: ["Rampa"],
      icpCriteria: { segments: ["B2C"], size: null, redFlags: [] },
    });
    expect(tenantConfig.select).toHaveBeenCalledWith(expect.stringContaining("icp_criteria"));
    expect(tenantConfig.select).toHaveBeenCalledWith(expect.stringContaining("offer_conditions"));
    expect(tenantConfig.eq).toHaveBeenCalledWith("tenant_id", actor.tenant.id);
  });

  it("normalizes malformed tenant list columns to empty domain collections", async () => {
    mockReadClients({
      tenant_config: createQuery({
        data: {
          id: "config-malformed",
          tenant_id: actor.tenant.id,
          sales_framework: "SPIN",
          ideal_customer_profile: "SaaS B2B",
          product_pain_points: null,
          common_objections: { invalid: true },
          average_ticket: "42000",
          market: "Tecnologia",
          decision_criteria: "ROI",
          updated_at: "2026-08-11T00:00:00.000Z",
        },
        error: null,
      }),
    });
    const { getTenantConfig } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).resolves.toMatchObject({
      productPainPoints: [],
      commonObjections: [],
      decisionCriteria: [],
      averageTicket: 42000,
    });
  });

  it("normalizes malformed offered conditions to an empty list", async () => {
    mockReadClients({
      tenant_config: createQuery({
        data: {
          id: "config-conditions",
          tenant_id: actor.tenant.id,
          sales_framework: "SPIN",
          ideal_customer_profile: "SaaS B2B",
          product_pain_points: ["Rampa"],
          common_objections: ["Preço"],
          average_ticket: "42000",
          market: "Tecnologia",
          decision_criteria: ["ROI"],
          icp_criteria: null,
          offer_conditions: "Garantia de 1 ano",
          updated_at: "2026-08-11T00:00:00.000Z",
        },
        error: null,
      }),
    });
    const { getTenantConfig } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).resolves.toMatchObject({ offerConditions: [] });
  });

  it("rejects a missing tenant configuration instead of returning unscoped data", async () => {
    mockReadClients({ tenant_config: createQuery({ data: null, error: null }) });

    const { getTenantConfig } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).rejects.toThrow(
      "Configuração do tenant não encontrada no Supabase."
    );
  });

  it("returns an existing journey without creating a duplicate", async () => {
    const userJourney = createQuery({ data: journeyRow, error: null });
    const admin = { from: vi.fn() };
    mockReadClients({ user_journey: userJourney }, admin);

    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({
      currentLevel: 2,
      completedLevels: [0, 1],
    });
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("creates a journey when the scoped journey does not exist", async () => {
    const { admin, getOrCreateUserJourney } = await mockMissingJourney({ data: journeyRow, error: null });
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ id: "journey-1" });
    expect(admin.from).toHaveBeenCalledWith("user_journey");
  });

  it("reads the concurrent winner when the first scoped GET remains memoized as missing", async () => {
    const { getOrCreateUserJourney } = await mockMissingJourney({ data: null, error: { code: "23505", message: "duplicate" } });
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ id: "journey-1", version: 9 });
  });

  it("surfaces failed creation", async () => {
    const missing = createQuery({ data: null, error: null });
    const rejectedInsert = createQuery({ data: null, error: { code: "42501", message: "write denied" } });
    mockReadClients(
      { user_journey: missing },
      { from: vi.fn(() => ({ insert: vi.fn(() => rejectedInsert) })) }
    );
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
    await expect(getOrCreateUserJourney(actor)).rejects.toThrow("write denied");

  });


  it("uses deterministic demo reads without a configured public client", async () => {
    mockReadClients({}, undefined, false);
    const {
      getOrCreateUserJourney,
      getTenantConfig,
    } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).resolves.toMatchObject({ tenantId: actor.tenant.id });
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ userId: actor.user.id });
  });

  it("uses deterministic demo reads for an explicit demo actor even when public env exists", async () => {
    mockReadClients({}, undefined, true);
    const { getOrCreateUserJourney, getTenantConfig } = await import(
      "@/lib/supabase/read-store"
    );
    const demoActor = { ...actor, demoMode: true };

    await expect(getTenantConfig(demoActor)).resolves.toMatchObject({ tenantId: actor.tenant.id });
    await expect(getOrCreateUserJourney(demoActor)).resolves.toMatchObject({ userId: actor.user.id });
  });

  it("propagates scoped PostgREST failures", async () => {
    mockReadClients({
      tenant_config: createQuery({ data: null, error: { message: "config denied" } }),
      user_journey: createQuery({ data: null, error: { message: "journey denied" } }),
      ai_usage: createQuery({ data: null, error: { message: "usage denied" }, count: null }),
    });
    const {
      getOrCreateUserJourney,
      getTenantConfig,
    } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).rejects.toThrow("config denied");
    await expect(getOrCreateUserJourney(actor)).rejects.toThrow("journey denied");
  });

  it("uses the authorized projection for persisted warmup evidence", async () => {
    mockReadClients({ user_journey: createQuery({ data: journeyRow, error: null }) });
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ version: 9, warmupCompletedLevels: [1, 2] });
  });


  it("propagates an error from the winner read after a concurrent insert", async () => {
    const userJourney = createQuery({ data: null, error: null });
    const inserted = createQuery({ data: null, error: { code: "23505", message: "duplicate" } });
    mockReadClients(
      { user_journey: userJourney },
      {
        from: vi.fn(() => ({ insert: vi.fn(() => inserted) })),
        rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "race read denied" } }),
      }
    );
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");

    await expect(getOrCreateUserJourney(actor)).rejects.toBeInstanceOf(Error);
  });

  it("rejects an empty insert result even when PostgREST provides no error payload", async () => {
    const missing = createQuery({ data: null, error: null });
    const emptyInsert = createQuery({ data: null, error: null });
    mockReadClients(
      { user_journey: missing },
      { from: vi.fn(() => ({ insert: vi.fn(() => emptyInsert) })) }
    );
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");

    await expect(getOrCreateUserJourney(actor)).rejects.toBeInstanceOf(Error);
  });
});

type Result = { data: unknown; error: { message: string; code?: string } | null; count?: number | null };

function createQuery(result: Result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    returns: vi.fn(() => Promise.resolve(result)),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (value: Result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return query;
}

function mockReadClients(
  queries: Record<string, ReturnType<typeof createQuery>>,
  admin: { from: ReturnType<typeof vi.fn>; rpc?: ReturnType<typeof vi.fn> } | undefined = undefined,
  configured = true
) {
  vi.doMock("@/lib/supabase/clients", () => ({
    hasSupabasePublicEnv: vi.fn(() => configured),
    createServerSupabaseClient: vi.fn(async () => ({
      from: vi.fn((table: string) => queries[table]),
    })),
  }));
  vi.doMock("@/lib/supabase/admin-client", () => ({
    createAdminSupabaseClient: vi.fn(() => ({ ...admin, rpc: admin?.rpc ?? vi.fn().mockResolvedValue({ error: null, data: {
      id: "journey-1", userId: actor.user.id, version: 9, currentLevel: 2, phase: "simulation",
      bossFightsUnlocked: { 0:false,1:false,2:false,3:false,4:false,5:false },
      recoveryWinsNeeded: 1, consecutiveSimulationWins: 2, completedLevels: [0,1], warmupCompletedLevels: [1,2],
    } }) })),
  }));
}

async function mockMissingJourney(insertResult: Result) {
  const inserted = createQuery(insertResult);
  const admin = { from: vi.fn(() => ({ insert: vi.fn(() => inserted) })) };
  mockReadClients({ user_journey: createQuery({ data: null, error: null }) }, admin);
  const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
  return { admin, getOrCreateUserJourney };
}
