import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor, buildSdrActor } from "./support/actors";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";

const range = parseAnalyticsDateRange({ from: "2026-06-01", to: "2026-06-14" });
afterEach(() => { vi.doUnmock("@/lib/supabase/clients"); vi.doUnmock("@/lib/supabase/admin-client"); vi.resetModules(); });

function mockClient(failure = false, getUserById: (id: string) => Promise<unknown> = vi.fn(async (id: string) => ({ data: { user: { id, user_metadata: { avatar_id: "ana-martins" } } }, error: null }))) {
  const queries: Record<string, ReturnType<typeof query>> = {};
  const client = { from: vi.fn((table: string) => queries[table] ??= query(table, failure)), auth: { admin: { getUserById } } };
  vi.doMock("@/lib/supabase/clients", () => ({ createServerSupabaseClient: vi.fn().mockResolvedValue(client) }));
  vi.doMock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: vi.fn(() => client) }));
  return { client, queries };
}

function query(table: string, failure: boolean) {
  let offset = 0;
  const q = {
    select: vi.fn(() => q), eq: vi.fn(() => q), in: vi.fn(() => q), lt: vi.fn(() => q), gte: vi.fn(() => q), order: vi.fn(() => q),
    range: vi.fn((from: number) => { offset = from; return q; }),
    overrideTypes: vi.fn(async () => ({ error: failure ? { message: "unavailable" } : null, data: rows(table, offset) })),
  };
  return q;
}

function rows(table: string, offset: number) {
  if (table === "users") return [{ id: "seller", full_name: "Ana", email: "ana@example.test" }];
  if (table === "user_journey") return [{ user_id: "seller", current_level: 3 }];
  if (table === "simulation_turns") return [];
  return Array.from({ length: offset === 0 ? 500 : 1 }, (_, index) => ({ id: `${offset}-${index}`, user_id: "seller", level_id: 3, status: "completed", active_elapsed_ms: 120000, completed_at: "2026-06-02T12:00:00Z" }));
}

describe("overview data access", () => {
  it("rejects an SDR before reading any team data", async () => {
    const { client } = mockClient();
    const { getOverviewForActor } = await import("@/lib/supabase/overview-store");
    await expect(getOverviewForActor(buildSdrActor(), range)).rejects.toThrow("Acesso não autorizado");
    expect(client.from).not.toHaveBeenCalled();
  });

  it("scopes all reads to the authenticated tenant and reads beyond the first API page", async () => {
    const { queries } = mockClient();
    const { getOverviewForActor } = await import("@/lib/supabase/overview-store");
    const actor = buildAdminActor();
    const snapshot = await getOverviewForActor(actor, range);
    expect(snapshot.evaluatedAttempts).toBe(501);
    expect(snapshot.sellers[0]).toMatchObject({ currentLevel: 3, attempts: 501, averageActiveMs: 120000 });
    expect(snapshot.averageActiveMsToComplete).toBe(120000);
    expect(queries.simulation_sessions.select).toHaveBeenCalledWith(expect.stringContaining("active_elapsed_ms"));
    expect(queries.simulation_sessions.select).not.toHaveBeenCalledWith(expect.stringContaining("patience"));
    expect(queries.simulation_turns.select).toHaveBeenCalledWith("session_id");
    for (const q of Object.values(queries)) expect(q.eq).toHaveBeenCalledWith("tenant_id", actor.tenant.id);
    expect(queries.users.eq).toHaveBeenCalledWith("role", "sdr");
    expect(queries.simulation_sessions.range).toHaveBeenCalledWith(500, 999);
    expect(queries.simulation_sessions.gte).toHaveBeenCalledWith("completed_at", range.from);
    expect(queries.simulation_sessions.lt).toHaveBeenCalledWith("completed_at", range.toExclusive);
  });

  it("reads each seller's chosen avatar and keeps the overview when an account cannot be read", async () => {
    mockClient();
    const { getOverviewForActor } = await import("@/lib/supabase/overview-store");
    expect((await getOverviewForActor(buildAdminActor(), range)).sellers[0].avatar).toBe("/illustrations/avatars/ana-martins.webp");
    vi.resetModules();
    mockClient(false, vi.fn(async () => ({ data: { user: null }, error: { message: "not found" } })));
    const { getOverviewForActor: readAgain } = await import("@/lib/supabase/overview-store");
    expect((await readAgain(buildAdminActor(), range)).sellers[0].avatar).toBeUndefined();
  });

  it("surfaces read failures rather than replacing real data with demo results", async () => {
    mockClient(true);
    const { getOverviewForActor } = await import("@/lib/supabase/overview-store");
    await expect(getOverviewForActor(buildAdminActor(), range)).rejects.toThrow("unavailable");
  });
});
