import { describe, expect, it, vi } from "vitest";
import { applyOperationSeed, assertSeedAccount, resetOperationSeed, resolveSeedDate } from "../../scripts/operation-seed-store.mjs";
import { OPERATION_SEED_ID, operationSeedSellers } from "../../scripts/operation-seed-data.mjs";

const tenant = "d0631f14-fd54-47d5-8829-6e2cc11da88f";
const seller = operationSeedSellers(tenant)[0];
const date = "2026-10-22";
const metadata = { cernify_seed_id: OPERATION_SEED_ID, cernify_seed_date: date, cernify_tenant_id: tenant, cernify_role: "sdr" };

describe("operation seed persistence", () => {
  it("refuses to adopt accounts from another tenant or without the seed marker", () => {
    const account = { id: seller.id, email: seller.email, app_metadata: metadata };
    expect(() => assertSeedAccount(account, seller)).not.toThrow();
    expect(() => assertSeedAccount({ ...account, app_metadata: {} }, seller)).toThrow();
    expect(() => assertSeedAccount({ ...account, app_metadata: { ...metadata, cernify_tenant_id: "other" } }, seller)).toThrow();
    expect(() => assertSeedAccount({ ...account, email: "real@example.com" }, seller)).toThrow();
  });

  it("reuses the original anchor date on later runs and rejects conflicting datasets", () => {
    expect(resolveSeedDate(undefined, [], new Date("2026-10-23T01:00:00Z"))).toBe("2026-10-21");
    expect(resolveSeedDate(undefined, [date], new Date("2027-01-01"))).toBe(date);
    expect(() => resolveSeedDate("2026-10-23", [date])).toThrow();
    expect(() => resolveSeedDate(undefined, [date, "2026-10-21"])).toThrow();
  });

  it("creates only unconfirmed demo accounts and writes dependent rows in order", async () => {
    const writes: Array<{ table: string; rows: unknown[] }> = [];
    const createUser = vi.fn(async () => ({ data: { user: { id: seller.id, email: seller.email, app_metadata: metadata } }, error: null }));
    const client = {
      auth: { admin: { createUser } },
      from: (table: string) => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: seller.id, tenant_id: tenant, role: "sdr", email: seller.email, removed_at: null }, error: null }) }) }),
        upsert: (rows: unknown[]) => { writes.push({ table, rows }); return { select: async () => ({ data: rows, error: null }) }; },
      }),
    };
    const session = { id: "simulation", phase: "simulation" };
    const boss = { id: "boss", phase: "boss" };
    const plan = { tenantId: tenant, endDate: date, newSellers: [seller], missing: { journeys: [{ user_id: seller.id }], sessions: [boss, session], turns: [{ id: "turn" }], telemetry: [{ id: "telemetry" }] } };
    await applyOperationSeed(client, plan);
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ id: seller.id, email_confirm: false, app_metadata: expect.objectContaining(metadata) }));
    expect(createUser).toHaveBeenCalledWith(expect.not.objectContaining({ password: expect.anything() }));
    expect(writes.map((write) => write.table)).toEqual(["user_journey", "simulation_sessions", "simulation_sessions", "simulation_turns", "telemetry_xapi"]);
    expect(writes[1].rows).toEqual([session]);
    expect(writes[2].rows).toEqual([boss]);
    writes.length = 0;
    await applyOperationSeed(client, { ...plan, newSellers: [], missing: { journeys: [], sessions: [], turns: [], telemetry: [] } });
    expect(writes).toEqual([]);
    expect(createUser).toHaveBeenCalledTimes(1);
  });

  it("resets only the seed accounts that already exist", async () => {
    const [existing, pending] = operationSeedSellers(tenant);
    const deleteUser = vi.fn(async () => ({ data: {}, error: null }));
    const plan = { sellers: [existing, pending], newSellers: [pending] };
    await expect(resetOperationSeed({ auth: { admin: { deleteUser } } }, plan)).resolves.toEqual([existing]);
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith(existing.id);
    const failing = { auth: { admin: { deleteUser: async () => ({ data: null, error: { message: "denied" } }) } } };
    await expect(resetOperationSeed(failing, plan)).rejects.toThrow("denied");
  });

  it("stops before writing training if Auth provisions a profile in the wrong tenant", async () => {
    const upsert = vi.fn();
    const client = {
      auth: { admin: { createUser: async () => ({ data: { user: { id: seller.id, email: seller.email, app_metadata: metadata } }, error: null }) } },
      from: () => ({ upsert, select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: seller.id, tenant_id: "other", role: "admin" }, error: null }) }) }) }),
    };
    await expect(applyOperationSeed(client, { tenantId: tenant, endDate: date, newSellers: [seller], missing: {} })).rejects.toThrow();
    expect(upsert).not.toHaveBeenCalled();
  });
});
