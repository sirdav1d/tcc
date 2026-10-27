import { beforeEach, expect, it, vi } from "vitest";
import { hasRegisteredSellers } from "@/lib/supabase/sellers-read-store";
import { SELLER_QUERY_PAGE_SIZE } from "@/constants/sellers";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const mocks = vi.hoisted(() => ({ client: vi.fn(), rows: vi.fn() }));
vi.mock("@/lib/supabase/clients", () => ({ createServerSupabaseClient: mocks.client }));

function query() {
  const q = { select: vi.fn(() => q), eq: vi.fn(() => q), order: vi.fn(() => q), range: vi.fn(() => q), overrideTypes: mocks.rows };
  return q;
}

beforeEach(() => { vi.clearAllMocks(); mocks.rows.mockResolvedValue({ data: [], error: null }); });

it.each([
  [[], false],
  [[{ id: "active" }], true],
  [[{ id: "removed", removed_at: "2026-10-23T12:00:00Z" }], false],
  [[{ id: "removed", removed_at: "2026-10-23T12:00:00Z" }, { id: "active", removed_at: null }], true],
])("uses the current seller roster, including legacy rows without removal metadata", async (data, expected) => {
  const q = query();
  mocks.client.mockResolvedValue({ from: vi.fn(() => q) });
  mocks.rows.mockResolvedValue({ data, error: null });
  const actor = buildAdminActor();
  expect(await hasRegisteredSellers(actor)).toBe(expected);
  expect(q.eq).toHaveBeenCalledWith("tenant_id", actor.tenant.id);
  expect(q.eq).toHaveBeenCalledWith("role", "sdr");
});

it("checks beyond a full page of removed sellers", async () => {
  const q = query();
  mocks.client.mockResolvedValue({ from: vi.fn(() => q) });
  mocks.rows.mockResolvedValueOnce({ data: Array.from({ length: SELLER_QUERY_PAGE_SIZE }, (_, id) => ({ id, removed_at: "removed" })), error: null });
  mocks.rows.mockResolvedValueOnce({ data: [{ id: "active" }], error: null });
  expect(await hasRegisteredSellers(buildAdminActor())).toBe(true);
  expect(q.range).toHaveBeenLastCalledWith(SELLER_QUERY_PAGE_SIZE, 2 * SELLER_QUERY_PAGE_SIZE - 1);
});

it("does not query sellers for an unauthorized user or demo account", async () => {
  await expect(hasRegisteredSellers(buildSdrActor())).rejects.toThrow("Acesso não autorizado");
  expect(await hasRegisteredSellers(buildAdminActor({ demoMode: true }))).toBe(true);
  expect(mocks.client).not.toHaveBeenCalled();
});

it("surfaces unavailable roster data instead of reporting an empty team", async () => {
  mocks.client.mockResolvedValue({ from: vi.fn(() => query()) });
  mocks.rows.mockResolvedValue({ data: null, error: { message: "unavailable" } });
  await expect(hasRegisteredSellers(buildAdminActor())).rejects.toThrow("Não foi possível carregar os vendedores");
});
