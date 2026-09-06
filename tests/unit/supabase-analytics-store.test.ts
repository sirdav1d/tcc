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
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("loads all live analytics sources in parallel with a bounded tenant date range", async () => {
    const queries = createAnalyticsQueries();
    mockAnalyticsClient(queries);
    const { getAnalyticsForActor } = await import("@/lib/supabase/analytics-store");

    const snapshot = await getAnalyticsForActor(actor, range);

    expect(snapshot.activeSdrs).toBe(1);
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
    mockAnalyticsClient(queries);
    const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");

    const evidence = await getAcademicEvidenceForActor(actor, range);

    expect(evidence).toMatchObject({
      tenantId: actor.tenant.id,
      aiUsage: [expect.objectContaining({ model: "model-1" })],
      tamResponses: [expect.objectContaining({ perceivedUsefulness: 5 })],
    });
    expect(queries.tam_responses.limit).toHaveBeenCalledWith(2000);
    expect(queries.telemetry_xapi.limit).toHaveBeenCalledWith(2000);
  });

  it("fails the read when any analytics source query fails", async () => {
    const queries = createAnalyticsQueries();
    queries.ai_usage.returns.mockResolvedValue({ data: null, error: { message: "usage denied" } });
    mockAnalyticsClient(queries);
    const { getAnalyticsForActor } = await import("@/lib/supabase/analytics-store");

    await expect(getAnalyticsForActor(actor, range)).rejects.toThrow("usage denied");
  });

  it.each(["dashboard", "export"])("keeps historical %s available before the related-session column is deployed", async (destination) => {
    const queries = createAnalyticsQueries();
    queries.ai_usage.returns.mockResolvedValueOnce({ data: null, error: {
      code: "42703", message: "column ai_usage.related_session_id does not exist",
    } });
    mockAnalyticsClient(queries);
    const store = await import("@/lib/supabase/analytics-store");

    if (destination === "dashboard") {
      expect(await store.getAnalyticsForActor(actor, range)).toMatchObject({ aiTokensUsed: 15 });
    } else {
      expect(await store.getAcademicEvidenceForActor(actor, range)).toMatchObject({
        aiUsage: [expect.objectContaining({ sessionId: "session-1", promptTokens: 10, completionTokens: 5 })],
      });
    }
    expect(queries.ai_usage.select).toHaveBeenCalledTimes(2);
    expect(queries.ai_usage.select.mock.calls[1][0]).not.toContain("related_session_id");
    expect(queries.ai_usage.eq).toHaveBeenNthCalledWith(2, "tenant_id", actor.tenant.id);
    expect(queries.ai_usage.limit).toHaveBeenNthCalledWith(2, destination === "dashboard" ? 500 : 2000);
    expect(queries.ai_usage.gte).toHaveBeenNthCalledWith(2, "created_at", range.from);
    expect(queries.ai_usage.lte).toHaveBeenNthCalledWith(2, "created_at", range.to);
  });

  it.each([
    { code: "42501", message: "permission denied for related_session_id" },
    { code: "42703", message: "column ai_usage.prompt_tokens does not exist" },
    { code: "08006", message: "connection failed" },
  ])("does not hide unrelated database errors during rollout: $code $message", async (error) => {
    const queries = createAnalyticsQueries();
    queries.ai_usage.returns.mockResolvedValueOnce({ data: null, error });
    mockAnalyticsClient(queries);
    const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");
    await expect(getAcademicEvidenceForActor(actor, range)).rejects.toThrow(error.message);
    expect(queries.ai_usage.select).toHaveBeenCalledTimes(1);
  });

  it("retains attempt attribution on a migrated database without a legacy retry", async () => {
    const queries = createAnalyticsQueries();
    queries.ai_usage.returns.mockResolvedValue({ error: null, data: [{
      session_id: null, related_session_id: "arena-session", provider: "test", model: "model-1",
      prompt_tokens: 20, completion_tokens: 10, estimated_cost_usd: null, ttfb_ms: 120,
    }] });
    mockAnalyticsClient(queries);
    const { getAcademicEvidenceForActor } = await import("@/lib/supabase/analytics-store");
    expect(await getAcademicEvidenceForActor(actor, range)).toMatchObject({
      aiUsage: [expect.objectContaining({ sessionId: "arena-session", promptTokens: 20, completionTokens: 10, estimatedCostUsd: null })],
    });
    expect(queries.ai_usage.select).toHaveBeenCalledTimes(1);
  });

  it("propagates a failed legacy retry instead of replacing usage with empty data", async () => {
    const queries = createAnalyticsQueries();
    queries.ai_usage.returns
      .mockResolvedValueOnce({ data: null, error: { code: "42703", message: "column ai_usage.related_session_id does not exist" } })
      .mockResolvedValueOnce({ data: null, error: { code: "42501", message: "legacy usage denied" } });
    mockAnalyticsClient(queries);
    const { getAnalyticsForActor } = await import("@/lib/supabase/analytics-store");
    await expect(getAnalyticsForActor(actor, range)).rejects.toThrow("legacy usage denied");
    expect(queries.ai_usage.select).toHaveBeenCalledTimes(2);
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

function createAnalyticsQueries() {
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
        persona_context: {},
        completed_at: "2026-08-10T12:00:00.000Z",
        started_at: "2026-08-10T11:00:00.000Z",
      },
    ]),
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

function createQuery(data: unknown[]) {
  const query = {
    select: vi.fn((columns: string) => { void columns; return query; }),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    gte: vi.fn(() => query),
    lte: vi.fn(() => query),
    returns: vi.fn().mockResolvedValue({ data, error: null }),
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
}
