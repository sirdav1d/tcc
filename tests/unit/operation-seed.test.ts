import { describe, expect, it } from "vitest";
import { buildOperationSeed, operationSeedSellers, planSeedRoster } from "../../scripts/operation-seed-data.mjs";
import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { validateXapiStatement } from "@/lib/telemetry/xapi";

const tenant = "d0631f14-fd54-47d5-8829-6e2cc11da88f";
const date = "2026-10-22";

describe("operation seed", () => {
  it("fills only available seller seats and preserves existing people", () => {
    const realSeller = { id: "existing", role: "sdr", removed_at: null };
    const manager = { id: "manager", role: "admin", removed_at: null };
    const sellers = planSeedRoster(tenant, [manager, realSeller]);
    expect(sellers).toHaveLength(4);
    expect(sellers.map((seller) => seller.id)).not.toContain(realSeller.id);
    const seededProfiles = sellers.map((seller) => ({ ...seller, role: "sdr", removed_at: null }));
    expect(planSeedRoster(tenant, [manager, realSeller, ...seededProfiles])).toEqual(sellers);
  });

  it("never restores removed sellers or exceeds the member limit", () => {
    const [seller] = operationSeedSellers(tenant);
    expect(() => planSeedRoster(tenant, [{ ...seller, role: "sdr", removed_at: date }])).toThrow();
    const fullTeam = Array.from({ length: 5 }, (_, id) => ({ id: String(id), role: "sdr", removed_at: null }));
    expect(() => planSeedRoster(tenant, fullTeam)).toThrow();
  });

  it("uses stable identifiers isolated by tenant and reserved example emails", () => {
    const first = operationSeedSellers(tenant);
    expect(first).toEqual(operationSeedSellers(tenant));
    const other = operationSeedSellers("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(first.some((seller) => other.some((item) => item.id === seller.id || item.email === seller.email))).toBe(false);
    expect(first.every((seller) => seller.email.endsWith("@seed.cernify.example"))).toBe(true);
  });

  it("builds complete, deterministic historical assessments for every session", () => {
    const sellers = planSeedRoster(tenant, [{ id: "existing", role: "sdr", removed_at: null }]);
    const seed = buildOperationSeed(tenant, sellers, date);
    expect(seed).toEqual(buildOperationSeed(tenant, sellers, date));
    expect(seed.sessions).toHaveLength(180);
    expect(seed.turns).toHaveLength(540);
    expect(seed.telemetry).toHaveLength(540);
    expect(new Set(seed.sessions.map((session) => session.id)).size).toBe(180);
    const sessions = new Map(seed.sessions.map((session) => [session.id, session]));
    const turns = new Map(seed.turns.map((turn) => [turn.id, turn]));
    const successfulSimulations = new Set(seed.sessions.filter((row) => row.phase === "simulation" && row.status === "completed").map((row) => `${row.user_id}:${row.level_id}`));
    for (const session of seed.sessions) {
      expect(session.tenant_id).toBe(tenant);
      expect(session.completed_at > session.started_at).toBe(true);
      expect(session.completed_at.slice(0, 10) <= date).toBe(true);
      expect(session.completed_at.slice(0, 10) >= "2026-07-31").toBe(true);
      expect(session.schema_version).toBe(2);
      if (session.phase === "boss") expect(successfulSimulations.has(`${session.user_id}:${session.level_id}`)).toBe(true);
    }
    for (const row of seed.telemetry) {
      const statement = row.xapi_statement;
      const ext = statement.result.extensions;
      const turn = turns.get(ext.turnId)!;
      const session = sessions.get(row.session_id)!;
      expect(turn.session_id).toBe(session.id);
      expect(turn.user_id).toBe(row.user_id);
      expect(turn.status).toBe("committed");
      expect(turn.rule_version).toBe(PEDAGOGY_RULE_VERSION);
      expect(ext.applicableCriteria).toEqual(PEDAGOGY_RUBRICS[session.level_id as 1].criteria.map((criterion) => `n${session.level_id}.${criterion}`));
      expect(ext.failureCodes).toEqual(turn.evaluation.failureCodes);
      expect(ext.synthetic).toBe(true);
      expect(validateXapiStatement(statement).success).toBe(true);
    }
  });

  it("populates recent activity, varied results and stages without future or cross-tenant records", () => {
    const seed = buildOperationSeed(tenant, operationSeedSellers(tenant), date);
    expect(new Set(seed.journeys.map((row) => row.current_level)).size).toBe(5);
    for (const seller of operationSeedSellers(tenant).filter((item) => item.attempts)) {
      const recent = seed.sessions.filter((row) => row.user_id === seller.id && row.completed_at >= "2026-10-17");
      expect(recent.length).toBeGreaterThan(0);
      expect(seed.sessions.some((row) => row.user_id === seller.id && row.status === "game_over")).toBe(true);
      expect(seed.sessions.some((row) => row.user_id === seller.id && row.status === "completed")).toBe(true);
    }
    expect(() => buildOperationSeed("bad-tenant", [], date)).toThrow();
    expect(() => buildOperationSeed(tenant, operationSeedSellers("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), date)).toThrow();
    expect(() => buildOperationSeed(tenant, [], "2026-02-30")).toThrow();
  });
});
