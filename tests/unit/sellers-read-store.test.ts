import { beforeEach, expect, it, vi } from "vitest";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { sellerScore } from "@/helpers/sellers";
import { getSellersForActor } from "@/lib/supabase/sellers-read-store";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const mocks = vi.hoisted(() => ({ client: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/supabase/clients", () => ({ createServerSupabaseClient: mocks.client }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: mocks.admin }));

const range = parseAnalyticsDateRange({ from: "2026-06-01", to: "2026-06-30" });
const session = (id: string, status: string, completedAt: string) => ({ id, user_id: "seller", level_id: 1, status, active_elapsed_ms: 240_000, completed_at: completedAt });
// One win inside the period; the five losses before it only count for the overall.
const sessions = [session("win", "completed", "2026-06-10T12:00:00Z"), ...Array.from({ length: 5 }, (_, index) => session(`loss-${index}`, "game_over", "2026-03-10T12:00:00Z"))];
const tables: Record<string, unknown[]> = {
  users: [{ id: "seller", full_name: "Ana Martins", email: "ana@example.test" }],
  user_journey: [{ user_id: "seller", current_level: 1 }],
  simulation_sessions: sessions,
  simulation_turns: Array.from({ length: 6 }, () => ({ session_id: "win" })),
};

function query(table: string) {
  const q: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "lt", "gte", "order", "range"]) q[method] = vi.fn(() => q);
  q.overrideTypes = vi.fn(async () => ({ data: tables[table], error: null }));
  return q;
}

beforeEach(() => {
  vi.clearAllMocks();
  const client = { from: vi.fn(query), auth: { admin: { getUserById: vi.fn(async () => ({ data: { user: null }, error: null })) } } };
  mocks.client.mockResolvedValue(client);
  mocks.admin.mockReturnValue(client);
});

it("scores the overall over the whole history while the other figures follow the period", async () => {
  const [seller] = await getSellersForActor(buildAdminActor(), range);
  expect(seller).toMatchObject({ attempts: 1, winRate: 100, email: "ana@example.test" });
  expect(seller.overall).toEqual(sellerScore({ attempts: 6, winRate: 17, averageMessages: 6, averageActiveMs: 240_000 }));
});

it("gives demo sellers an overall as well", async () => {
  const sellers = await getSellersForActor(buildAdminActor({ demoMode: true }), range);
  expect(sellers.some((seller) => seller.overall !== null)).toBe(true);
  expect(mocks.client).not.toHaveBeenCalled();
});

it("refuses a seller before reading any data", async () => {
  await expect(getSellersForActor(buildSdrActor(), range)).rejects.toThrow("Acesso não autorizado");
  expect(mocks.client).not.toHaveBeenCalled();
});
