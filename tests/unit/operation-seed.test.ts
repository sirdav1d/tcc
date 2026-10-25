import { describe, expect, it } from "vitest";
import { buildOperationSeed, operationSeedSellers, planSeedRoster } from "../../scripts/operation-seed-data.mjs";
import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { LEAD_FIRST_NAMES, LEAD_ROLES, LEAD_SURNAMES, MOODS } from "@/constants/personas";
import { buildOverview } from "@/helpers/analytics/overview";
import { validateXapiStatement } from "@/lib/telemetry/xapi";

const tenant = "d0631f14-fd54-47d5-8829-6e2cc11da88f";
const date = "2026-10-22";
const BOSS_TIME_LIMIT_MS = 480_000;
const SESSION_COLUMNS = ["active_elapsed_ms", "attempt_seed", "clock_paused", "clock_started_at", "completed_at", "crm_state", "crm_version", "id", "level_id",
  "persona_context", "phase", "schema_version", "started_at", "state_version", "status", "tenant_id", "termination_reason", "user_id"];
const EVALUATION_FIELDS = ["bossUnlocked", "evidenceIds", "failureCodes", "feedback", "gameOver", "leadReplyText", "levelCompleted", "promptInjectionDetected",
  "recoveryWinsNeeded", "ruleVersion", "seedId", "synthetic", "techniqueIdentified", "telemetryVerbs"];

function leadOf(session: { persona_context: unknown }) {
  return (session.persona_context as { persona: { name: string; role: string; disc: string; mood: string } }).persona;
}

const isTimeExpiredStatement = (row: { xapi_statement: { verb: { id: string } } }) => row.xapi_statement.verb.id === "time-expired";

function seedSessionsByUser() {
  const seed = buildOperationSeed(tenant, operationSeedSellers(tenant), date);
  return { seed, byUser: Map.groupBy(seed.sessions, (session) => session.user_id) };
}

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
    const committedTurns = seed.sessions.reduce((total, session) => total + session.state_version, 0);
    expect(seed.turns).toHaveLength(committedTurns);
    const expired = seed.sessions.filter((session) => session.termination_reason === "time_expired");
    expect(seed.telemetry).toHaveLength(committedTurns + expired.length);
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
    for (const row of seed.telemetry.filter((item) => !isTimeExpiredStatement(item))) {
      const statement = row.xapi_statement;
      const ext = statement.result.extensions as { turnId: string; applicableCriteria: string[]; failureCodes: string[]; synthetic: boolean };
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

  it("writes only the current attempt columns and evaluation fields", () => {
    const { seed } = seedSessionsByUser();
    for (const session of seed.sessions) expect(Object.keys(session).sort()).toEqual(SESSION_COLUMNS);
    for (const turn of seed.turns) expect(Object.keys(turn.evaluation).sort()).toEqual(EVALUATION_FIELDS);
  });

  it("records active time per attempt: wins within 3 to 7 minutes, expiry at the limit, the rest below it", () => {
    const { seed } = seedSessionsByUser();
    for (const session of seed.sessions) {
      if (session.status === "completed") {
        expect(session.active_elapsed_ms).toBeGreaterThanOrEqual(180_000);
        expect(session.active_elapsed_ms).toBeLessThanOrEqual(420_000);
      } else if (session.termination_reason === "time_expired") {
        expect(session.active_elapsed_ms).toBeGreaterThanOrEqual(BOSS_TIME_LIMIT_MS);
      } else {
        expect(session.active_elapsed_ms).toBeLessThan(BOSS_TIME_LIMIT_MS);
      }
    }
  });

  it("commits one numbered turn per message, the last one when a won attempt ends", () => {
    const { seed } = seedSessionsByUser();
    const bySession = Map.groupBy(seed.turns, (turn) => turn.session_id);
    for (const session of seed.sessions) {
      const turns = bySession.get(session.id)!;
      expect(turns).toHaveLength(session.state_version);
      expect(turns.map((turn) => turn.ordinal)).toEqual(turns.map((_, index) => index + 1));
      const last = turns.at(-1)!;
      if (session.status === "completed") expect(last.committed_at).toBe(session.completed_at);
      else expect(last.committed_at < session.completed_at).toBe(true);
    }
  });

  it("ends attempts the way the product does: only a final challenge expires, other unfinished attempts are abandoned", () => {
    const { seed } = seedSessionsByUser();
    const turnsBySession = Map.groupBy(seed.turns, (turn) => turn.session_id);
    const expiredStatements = Map.groupBy(seed.telemetry.filter(isTimeExpiredStatement), (row) => row.session_id);
    for (const session of seed.sessions) {
      const lastTurn = turnsBySession.get(session.id)!.at(-1)!;
      const statements = expiredStatements.get(session.id) ?? [];
      if (session.status === "completed") {
        expect(session.termination_reason).toBeNull();
        expect(lastTurn.evaluation.levelCompleted).toBe(true);
        expect(statements).toHaveLength(0);
        continue;
      }
      expect(lastTurn.evaluation.levelCompleted).toBe(false);
      expect(lastTurn.evaluation.failureCodes).toEqual([expect.stringMatching(`^missing:n${session.level_id}\\.`)]);
      if (session.status === "abandoned") {
        expect(session.phase).toBe("simulation");
        expect(session.termination_reason).toBeNull();
        expect(session.completed_at).toBeTruthy();
        expect(statements).toHaveLength(0);
        continue;
      }
      expect(session.status).toBe("game_over");
      expect(session.phase).toBe("boss");
      expect(session.termination_reason).toBe("time_expired");
      expect(session.active_elapsed_ms).toBeGreaterThanOrEqual(BOSS_TIME_LIMIT_MS);
      expect(statements).toHaveLength(1);
      const statement = statements[0].xapi_statement;
      expect(statement.result).toMatchObject({ success: false, extensions: { activeElapsedMs: session.active_elapsed_ms, levelId: session.level_id } });
      expect(statement.timestamp).toBe(session.completed_at);
      expect(validateXapiStatement(statement).success).toBe(true);
    }
    expect(seed.sessions.some((session) => session.status === "game_over")).toBe(true);
    expect(seed.sessions.some((session) => session.status === "abandoned")).toBe(true);
  });

  it("never seeds a lost turn: no game over without a detected prompt injection, no lost verb", () => {
    const { seed } = seedSessionsByUser();
    for (const turn of seed.turns) {
      if (turn.evaluation.gameOver) expect(turn.evaluation.promptInjectionDetected).toBe(true);
      expect(turn.evaluation.telemetryVerbs.filter((verb: string) => verb.startsWith("lost-"))).toEqual([]);
    }
  });

  it("freezes a product-like synthetic lead per attempt that never repeats on the same level", () => {
    const { seed, byUser } = seedSessionsByUser();
    const roles = new Map(LEAD_ROLES.map((role) => [role.title, role]));
    for (const session of seed.sessions) {
      const context = session.persona_context as { attemptSeed: string; behaviorDirectives: string[] };
      const lead = leadOf(session);
      const [firstName, surname, ...rest] = lead.name.split(" ");
      const role = roles.get(lead.role)!;
      expect(rest).toEqual([]);
      expect(LEAD_FIRST_NAMES[role.gender]).toContain(firstName);
      expect(LEAD_SURNAMES).toContain(surname);
      expect(role.canApprove).toBe(false);
      expect(MOODS).toContain(lead.mood);
      expect(context.attemptSeed).toBe(session.id);
      expect(context.behaviorDirectives).toEqual([]);
    }
    for (const sessions of byUser.values()) {
      sessions.slice(1).forEach((session, index) => {
        const previous = sessions[index];
        if (previous.level_id !== session.level_id) return;
        expect(leadOf(session).name.split(" ")[0]).not.toBe(leadOf(previous).name.split(" ")[0]);
        expect(leadOf(session).disc).not.toBe(leadOf(previous).disc);
      });
    }
    expect([...new Set(seed.sessions.map((session) => leadOf(session).disc))].sort()).toEqual(["C", "D", "I", "S"]);
  });

  it("keeps lead names distinct from the seeded sellers", () => {
    const { seed } = seedSessionsByUser();
    const sellerNames = new Set(operationSeedSellers(tenant).map((seller) => seller.name));
    expect(seed.sessions.some((session) => sellerNames.has(leadOf(session).name))).toBe(false);
  });

  it("feeds the manager completion metrics with plausible messages and time", () => {
    const { seed } = seedSessionsByUser();
    const sellers = operationSeedSellers(tenant).map((seller) => ({ id: seller.id, full_name: seller.name, email: seller.email, user_journey: [{ current_level: seller.level }] }));
    const range = { from: "2026-07-01T00:00:00Z", toExclusive: "2026-10-23T00:00:00Z", fromDate: "2026-07-01", toDateInclusive: "2026-10-22", label: "demo", query: "" };
    const overview = buildOverview(sellers, seed.sessions, range, seed.turns);
    expect(overview.evaluatedAttempts).toBe(seed.sessions.filter((session) => session.status !== "abandoned").length);
    expect(overview.gaps.some((gap) => (gap.numerator ?? 0) > 0)).toBe(true);
    expect(overview.averageMessagesToComplete).toBeGreaterThanOrEqual(5);
    expect(overview.averageMessagesToComplete).toBeLessThanOrEqual(9);
    expect(overview.averageActiveMsToComplete).toBeGreaterThanOrEqual(180_000);
    expect(overview.averageActiveMsToComplete).toBeLessThanOrEqual(420_000);
    for (const seller of overview.sellers.filter((item) => item.attempts)) expect(seller.averageMessages).not.toBeNull();
  });
});
