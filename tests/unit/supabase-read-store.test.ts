import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/lib/auth/current-user";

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
        updated_at: "2026-08-11T00:00:00.000Z",
      },
      error: null,
    });
    mockReadClients({ tenant_config: tenantConfig });

    const { getTenantConfig } = await import("@/lib/supabase/read-store");
    const config = await getTenantConfig(actor);

    expect(config).toMatchObject({
      tenantId: actor.tenant.id,
      averageTicket: 42000,
      productPainPoints: ["Rampa"],
    });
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

  it("rejects a missing tenant configuration instead of returning unscoped data", async () => {
    mockReadClients({ tenant_config: createQuery({ data: null, error: null }) });

    const { getTenantConfig } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).rejects.toThrow(
      "Configuração do tenant não encontrada no Supabase."
    );
  });

  it("maps tenant audit entries and propagates query errors", async () => {
    const auditQuery = createQuery({
      data: [
        {
          id: "audit-1",
          tenant_id: actor.tenant.id,
          user_id: actor.user.id,
          previous_config: { salesFramework: "BANT" },
          next_config: { salesFramework: "SPIN" },
          created_at: "2026-08-11T00:00:00.000Z",
        },
      ],
      error: null,
    });
    mockReadClients({ tenant_config_audit: auditQuery });
    const { getTenantConfigAuditForActor } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfigAuditForActor(actor, 3)).resolves.toEqual([
      expect.objectContaining({ changedFields: ["Framework de vendas"] }),
    ]);
    expect(auditQuery.limit).toHaveBeenCalledWith(3);

    vi.resetModules();
    mockReadClients({
      tenant_config_audit: createQuery({ data: null, error: { message: "audit denied" } }),
    });
    const { getTenantConfigAuditForActor: readAudit } = await import("@/lib/supabase/read-store");
    await expect(readAudit(actor)).rejects.toThrow("audit denied");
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
    const userJourney = createQuery({ data: null, error: null });
    const inserted = createQuery({ data: journeyRow, error: null });
    const admin = { from: vi.fn(() => ({ insert: vi.fn(() => inserted) })) };
    mockReadClients({ user_journey: userJourney }, admin);

    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ id: "journey-1" });
    expect(admin.from).toHaveBeenCalledWith("user_journey");
  });

  it("returns the winner of a concurrent journey creation", async () => {
    const userJourney = createQuerySequence([
      { data: null, error: null },
      { data: journeyRow, error: null },
    ]);
    const inserted = createQuery({ data: null, error: { code: "23505", message: "duplicate" } });
    const admin = { from: vi.fn(() => ({ insert: vi.fn(() => inserted) })) };
    mockReadClients({ user_journey: userJourney }, admin);

    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ id: "journey-1" });
    expect(userJourney.maybeSingle).toHaveBeenCalledTimes(2);
  });

  it("surfaces failed creation and unresolved concurrent creation", async () => {
    const missing = createQuery({ data: null, error: null });
    const rejectedInsert = createQuery({ data: null, error: { code: "42501", message: "write denied" } });
    mockReadClients(
      { user_journey: missing },
      { from: vi.fn(() => ({ insert: vi.fn(() => rejectedInsert) })) }
    );
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");
    await expect(getOrCreateUserJourney(actor)).rejects.toThrow("write denied");

    vi.resetModules();
    const racedMissing = createQuerySequence([
      { data: null, error: null },
      { data: null, error: null },
    ]);
    const conflictInsert = createQuery({ data: null, error: { code: "23505", message: "duplicate" } });
    mockReadClients(
      { user_journey: racedMissing },
      { from: vi.fn(() => ({ insert: vi.fn(() => conflictInsert) })) }
    );
    const { getOrCreateUserJourney: readJourney } = await import("@/lib/supabase/read-store");
    await expect(readJourney(actor)).rejects.toThrow("Jornada do usuário não foi criada no Supabase.");
  });

  it("recognizes recorded AI usage only for the actor scoped session", async () => {
    const usageQuery = createQuery({ data: null, error: null, count: 1 });
    mockReadClients({ ai_usage: usageQuery });
    const { hasRecordedSimulationTurn } = await import("@/lib/supabase/read-store");

    await expect(hasRecordedSimulationTurn(actor, "session-1", "turn-1")).resolves.toBe(true);
    expect(usageQuery.eq).toHaveBeenNthCalledWith(1, "tenant_id", actor.tenant.id);
    expect(usageQuery.eq).toHaveBeenNthCalledWith(2, "user_id", actor.user.id);
    expect(usageQuery.eq).toHaveBeenNthCalledWith(3, "session_id", "session-1");
  });

  it("uses deterministic demo reads without a configured public client", async () => {
    mockReadClients({}, undefined, false);
    const {
      getOrCreateUserJourney,
      getTenantConfig,
      getTenantConfigAuditForActor,
      hasRecordedSimulationTurn,
    } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).resolves.toMatchObject({ tenantId: actor.tenant.id });
    await expect(getTenantConfigAuditForActor(actor)).resolves.toHaveLength(2);
    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({ userId: actor.user.id });
    await expect(hasRecordedSimulationTurn(actor, "session-1", "turn-1")).resolves.toBe(false);
  });

  it("uses deterministic demo reads for an explicit demo actor even when public env exists", async () => {
    mockReadClients({}, undefined, true);
    const { getOrCreateUserJourney, getTenantConfig, hasRecordedSimulationTurn } = await import(
      "@/lib/supabase/read-store"
    );
    const demoActor = { ...actor, demoMode: true };

    await expect(getTenantConfig(demoActor)).resolves.toMatchObject({ tenantId: actor.tenant.id });
    await expect(getOrCreateUserJourney(demoActor)).resolves.toMatchObject({ userId: actor.user.id });
    await expect(hasRecordedSimulationTurn(demoActor, "session-1", "turn-1")).resolves.toBe(false);
  });

  it("propagates scoped PostgREST failures and normalizes an empty audit result", async () => {
    mockReadClients({
      tenant_config: createQuery({ data: null, error: { message: "config denied" } }),
      tenant_config_audit: createQuery({ data: null, error: null }),
      user_journey: createQuery({ data: null, error: { message: "journey denied" } }),
      ai_usage: createQuery({ data: null, error: { message: "usage denied" }, count: null }),
    });
    const {
      getOrCreateUserJourney,
      getTenantConfig,
      getTenantConfigAuditForActor,
      hasRecordedSimulationTurn,
    } = await import("@/lib/supabase/read-store");

    await expect(getTenantConfig(actor)).rejects.toThrow("config denied");
    await expect(getTenantConfigAuditForActor(actor)).resolves.toEqual([]);
    await expect(getOrCreateUserJourney(actor)).rejects.toThrow("journey denied");
    await expect(hasRecordedSimulationTurn(actor, "session-1", "turn-1")).rejects.toThrow("usage denied");
  });

  it("normalizes malformed persisted journey collections and out-of-range levels", async () => {
    const malformedJourney = createQuery({
      data: {
        ...journeyRow,
        current_level: 99,
        boss_fights_unlocked: null,
        completed_levels: "not-an-array",
      },
      error: null,
    });
    mockReadClients({ user_journey: malformedJourney });
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");

    await expect(getOrCreateUserJourney(actor)).resolves.toMatchObject({
      currentLevel: 0,
      completedLevels: [],
      bossFightsUnlocked: createInitialBossMap(),
    });
  });

  it("returns false when the scoped usage count is null", async () => {
    mockReadClients({ ai_usage: createQuery({ data: null, error: null, count: null }) });
    const { hasRecordedSimulationTurn } = await import("@/lib/supabase/read-store");

    await expect(hasRecordedSimulationTurn(actor, "session-1", "turn-1")).resolves.toBe(false);
  });

  it("propagates an error from the winner read after a concurrent insert", async () => {
    const userJourney = createQuerySequence([
      { data: null, error: null },
      { data: null, error: { message: "race read denied" } },
    ]);
    const inserted = createQuery({ data: null, error: { code: "23505", message: "duplicate" } });
    mockReadClients(
      { user_journey: userJourney },
      { from: vi.fn(() => ({ insert: vi.fn(() => inserted) })) }
    );
    const { getOrCreateUserJourney } = await import("@/lib/supabase/read-store");

    await expect(getOrCreateUserJourney(actor)).rejects.toThrow("race read denied");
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

function createInitialBossMap() {
  return { 0: false, 1: true, 2: false, 3: false, 4: false, 5: false };
}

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

function createQuerySequence(results: Result[]) {
  const query = createQuery(results[0]);
  query.maybeSingle.mockImplementation(() => Promise.resolve(results.shift()!));
  return query;
}

function mockReadClients(
  queries: Record<string, ReturnType<typeof createQuery>>,
  admin: { from: ReturnType<typeof vi.fn> } | undefined = undefined,
  configured = true
) {
  vi.doMock("@/lib/supabase/clients", () => ({
    hasSupabasePublicEnv: vi.fn(() => configured),
    createServerSupabaseClient: vi.fn(async () => ({
      from: vi.fn((table: string) => queries[table]),
    })),
  }));
  vi.doMock("@/lib/supabase/admin-client", () => ({
    createAdminSupabaseClient: vi.fn(() => admin),
  }));
}
