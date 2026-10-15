import { afterEach, describe, expect, it, vi } from "vitest";
import { demoAnalytics, demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/lib/auth/current-user";
import type { AnalyticsDateRange } from "@/helpers/analytics/filters";

const actor: CurrentActor = {
  user: demoUsers[0],
  tenant: demoTenant,
  supabaseUserId: demoUsers[0].id,
  demoMode: false,
};

const range: AnalyticsDateRange = {
  from: "2026-08-01T00:00:00.000Z",
  to: "2026-08-11T23:59:59.999Z",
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

  it("loads dashboard metrics with restricted session columns and a bounded tenant date range", async () => {
    const queries = createAnalyticsQueries();
    const { createAdminSupabaseClient } = mockAnalyticsClient(queries);
    const { getAnalyticsForActor } = await import("@/lib/supabase/analytics-store");

    const snapshot = await getAnalyticsForActor(actor, range);

    expect(snapshot.activeSdrs).toBe(1);
    expect(snapshot.aiTokensUsed).toBe(15);
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
    for (const table of ["telemetry_xapi", "ai_usage", "simulation_sessions"] as const) {
      expect(queries[table].eq).toHaveBeenCalledWith("tenant_id", actor.tenant.id);
      expect(queries[table].gte).toHaveBeenCalled();
      expect(queries[table].lte).toHaveBeenCalled();
      expect(queries[table].limit).toHaveBeenCalledWith(500);
    }
    expect(queries.tam_responses.returns).not.toHaveBeenCalled();
  });

  it("omits date predicates when a live analytics range has no boundaries", async () => {
    const queries = createAnalyticsQueries();
    mockAnalyticsClient(queries);
    const { getAnalyticsForActor } = await import("@/lib/supabase/analytics-store");

    await getAnalyticsForActor(actor, { label: "Todo o período", query: "" });

    expect(queries.telemetry_xapi.gte).not.toHaveBeenCalled();
    expect(queries.telemetry_xapi.lte).not.toHaveBeenCalled();
  });

  it("exports all academic evidence sources including TAM with the export limit", async () => {
    const queries = createAnalyticsQueries();
    const { adminQueries } = mockAnalyticsClient(queries);
    const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");

    const evidence = await getAcademicEvidenceForActor(actor, range);

    expect(evidence).toMatchObject({
      tenantId: actor.tenant.id,
      aiUsage: [expect.objectContaining({ model: "model-1" })],
      sessions: [expect.objectContaining({
        attemptSeed: "seed-1",
        personaContext: { persona: { name: "Ana", mood: "cética" } },
      })],
      tamResponses: [expect.objectContaining({ perceivedUsefulness: 5 })],
    });
    expect(adminQueries.simulation_sessions.eq).toHaveBeenCalledWith("tenant_id", actor.tenant.id);
    expect(adminQueries.simulation_sessions.gte).toHaveBeenCalledWith("started_at", range.from);
    expect(adminQueries.simulation_sessions.lte).toHaveBeenCalledWith("started_at", range.to);
    expect(adminQueries.simulation_sessions.limit).toHaveBeenCalledWith(2000);
    expect(queries.tam_responses.limit).toHaveBeenCalledWith(2000);
    expect(queries.telemetry_xapi.limit).toHaveBeenCalledWith(2000);
  });

  it("rejects academic exports by an SDR before opening the administrative client", async () => {
    const { createAdminSupabaseClient } = mockAnalyticsClient(createAnalyticsQueries());
    const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");

    await expect(getAcademicEvidenceForActor({ ...actor, user: demoUsers[1] }, range))
      .rejects.toMatchObject({ name: "AuthorizationError" });
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("fails the read when any analytics source query fails", async () => {
    const queries = createAnalyticsQueries();
    queries.ai_usage.returns.mockResolvedValue({ data: null, error: { message: "usage denied" } });
    mockAnalyticsClient(queries);
    const { getAnalyticsForActor } = await import("@/lib/supabase/analytics-store");

    await expect(getAnalyticsForActor(actor, range)).rejects.toThrow("usage denied");
  });

  it("uses static demo analytics and evidence without touching the database", async () => {
    const from = vi.fn();
    mockAnalyticsClient({} as ReturnType<typeof createAnalyticsQueries>, false, from);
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

function createAnalyticsQueries(privileged = false) {
  return {
    telemetry_xapi: createQuery([
      {
        id: "event-1",
        tenant_id: actor.tenant.id,
        user_id: actor.user.id,
        session_id: "session-1",
        xapi_statement: {},
        created_at: "2026-08-10T12:00:00.000Z",
      },
    ]),
    ai_usage: createQuery([
      {
        session_id: "session-1",
        provider: "test",
        model: "model-1",
        prompt_tokens: 10,
        completion_tokens: 5,
        estimated_cost_usd: 0.001,
        ttfb_ms: 200,
      },
    ]),
    user_journey: createQuery([{ user_id: actor.user.id, current_level: 1, completed_levels: [0] }]),
    simulation_sessions: createQuery([
      {
        user_id: actor.user.id,
        level_id: 1,
        phase: "simulation",
        status: "completed",
        patience_current: 50,
        attempt_seed: "seed-1",
        persona_context: { persona: { name: "Ana", mood: "cética" } },
        completed_at: "2026-08-10T12:00:00.000Z",
        started_at: "2026-08-10T11:00:00.000Z",
      },
    ], privileged ? [] : ["attempt_seed", "persona_context"]),
    tam_responses: createQuery([
      {
        id: "tam-1",
        tenant_id: actor.tenant.id,
        user_id: actor.user.id,
        perceived_usefulness: 5,
        perceived_ease_of_use: 4,
        behavioral_intention: 5,
        comments: "Muito útil",
        created_at: "2026-08-10T12:00:00.000Z",
      },
    ]),
  };
}

function createQuery(data: Record<string, unknown>[], blockedColumns: string[] = []) {
  let selectedColumns: string[] = [];
  const query = {
    select: vi.fn((columns: string) => {
      selectedColumns = columns.split(",").map((column) => column.trim());
      return query;
    }),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    gte: vi.fn(() => query),
    lte: vi.fn(() => query),
    returns: vi.fn(async () => {
      if (selectedColumns.some((column) => blockedColumns.includes(column))) {
        return { data: null, error: { message: "permission denied for table simulation_sessions" } };
      }
      return {
        data: data.map((row) => Object.fromEntries(selectedColumns.map((column) => [column, row[column]]))),
        error: null,
      };
    }),
  };
  return query;
}

function mockAnalyticsClient(
  queries: ReturnType<typeof createAnalyticsQueries>,
  configured = true,
  from = vi.fn((table: string) => queries[table as keyof typeof queries])
) {
  vi.doMock("@/lib/supabase/clients", () => ({
    hasSupabasePublicEnv: vi.fn(() => configured),
    createServerSupabaseClient: vi.fn(async () => ({ from })),
  }));
  const adminQueries = createAnalyticsQueries(true);
  const createAdminSupabaseClient = vi.fn(() => ({
    from: vi.fn((table: string) => adminQueries[table as keyof typeof adminQueries]),
  }));
  vi.doMock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient }));

  return { adminQueries, createAdminSupabaseClient };
}
