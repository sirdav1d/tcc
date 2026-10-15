import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
let fixture: TestFixture;
type User = TestFixture["users"][number];
test.describe("persisted simulation attempts v2", () => {
  test.beforeAll(async () => { fixture = await createIsolatedFixture(); });
  test.afterAll(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });
  test("concurrent starts resume one attempt; replay and restart preserve history", async () => {
    const user = fixture.users[0]; const version = await prepare(user);
    const requestId = randomUUID();
    const inputs = [params(user, version, requestId), params(user, version)];
    const results = await Promise.all(inputs.map((input) => fixture.admin.rpc("start_simulation_attempt", input)));
    results.forEach((r) => expect(r.error).toBeNull());
    const attempt = results[0].data.attempt;
    expect(results[1].data.attempt.id).toBe(attempt.id);
    expect(attempt).toMatchObject({ patience: 70, stateVersion: 0, crmVersion: 0, messages: [] });
    const replay = await fixture.admin.rpc("start_simulation_attempt", inputs[0]);
    expect(replay.data).toEqual(results[0].data);
    const conflict = await fixture.admin.rpc("start_simulation_attempt", { ...inputs[0], p_expected_journey_version: version + 1 });
    expect(conflict.data.code).toBe("state-conflict");
    const reload = await fixture.admin.rpc("get_active_simulation_attempt", identity(user));
    expect(reload.data.id).toBe(attempt.id);
    const clock = await fixture.admin.from("simulation_sessions").update({ active_elapsed_ms: 321, clock_started_at: new Date(Date.now() - 20_000).toISOString() }).eq("id", attempt.id);
    expect(clock.error).toBeNull();
    const running = await fixture.admin.rpc("read_simulation_attempt", { ...identity(user), p_session_id: attempt.id });
    expect(running.error).toBeNull();
    const restarted = await fixture.admin.rpc("start_simulation_attempt", { ...params(user, version), p_restart_session_id: attempt.id, p_expected_state_version: 0 });
    expect(restarted.error).toBeNull(); expect(restarted.data.attempt.id).not.toBe(attempt.id);
    const old = await fixture.admin.from("simulation_sessions").select("status").eq("id", attempt.id).single();
    expect(old.data?.status).toBe("abandoned");
    const abandoned = await fixture.admin.rpc("read_simulation_attempt", { ...identity(user), p_session_id: attempt.id });
    expect(abandoned.error).toBeNull();
    expect(abandoned.data.clockPaused).toBe(true);
    expect(abandoned.data.activeElapsedMs).toBeGreaterThanOrEqual(running.data.activeElapsedMs);
    const stableClock = await fixture.admin.rpc("read_simulation_attempt", { ...identity(user), p_session_id: attempt.id });
    expect(stableClock.data.activeElapsedMs).toBe(abandoned.data.activeElapsedMs);
    const oldReplay = await fixture.admin.rpc("start_simulation_attempt", inputs[0]);
    expect(oldReplay.data).toEqual(results[0].data);
  });
  for (const { status, phase } of [{ status: "game_over", phase: "simulation" }, { status: "completed", phase: "simulation" }, { status: "game_over", phase: "boss" }]) {
    test(`restarts ${phase} ${status} with CAS and replay while preserving the terminal row`, async () => {
      const user = fixture.users[1];
      const { version, id } = await prepareStartedAttempt(user);
      const terminal = await fixture.admin.from("simulation_sessions").update({ status, phase, state_version: 3, completed_at: new Date().toISOString(), clock_paused: true, active_elapsed_ms: 54321 }).eq("id", id).select("*").single();
      expect(terminal.error).toBeNull();
      const input = { ...params(user, version), p_restart_session_id: id, p_expected_state_version: 3 };
      const staleVersion = await fixture.admin.rpc("start_simulation_attempt", { ...input, p_request_id: randomUUID(), p_expected_state_version: 2 });
      expect(staleVersion.error).toBeNull(); expect(staleVersion.data.code).toBe("state-conflict");
      const restarted = await fixture.admin.rpc("start_simulation_attempt", input);
      expect(restarted.error).toBeNull(); expect(restarted.data.attempt.id).not.toBe(id);
      expect(restarted.data.attempt).toMatchObject({ status: "active", phase: "simulation", patience: 70, stateVersion: 0 });
      const replay = await fixture.admin.rpc("start_simulation_attempt", input);
      expect(replay.data).toEqual(restarted.data);
      const staleId = await fixture.admin.rpc("start_simulation_attempt", { ...input, p_request_id: randomUUID() });
      expect(staleId.error).toBeNull(); expect(staleId.data).toMatchObject({ code: "state-conflict", attempt: { id: restarted.data.attempt.id } });
      const retained = await fixture.admin.from("simulation_sessions").select("*").eq("id", id).single();
      expect(retained.data).toEqual(terminal.data);
      const active = await fixture.admin.from("simulation_sessions").select("id").eq("user_id", user.id).eq("schema_version", 2).eq("status", "active");
      expect(active.error).toBeNull(); expect(active.data).toEqual([{ id: restarted.data.attempt.id }]);
    });
  }
  test("boss completion cannot skip the next level briefing or warmup", async () => {
    const user = fixture.users[1];
    const { id } = await prepareStartedAttempt(user);
    const terminal = await fixture.admin.from("simulation_sessions").update({ phase: "boss", status: "completed", state_version: 4, clock_paused: true, completed_at: new Date().toISOString() }).eq("id", id);
    expect(terminal.error).toBeNull();
    for (const phase of ["briefing", "warmup"]) {
      const journey = await fixture.admin.from("user_journey").update({ current_level: 2, phase }).eq("user_id", user.id).select("version").single();
      expect(journey.error).toBeNull();
      const blocked = await fixture.admin.rpc("start_simulation_attempt", { ...params(user, journey.data!.version), p_restart_session_id: id, p_expected_state_version: 4 });
      expect(blocked.error).not.toBeNull();
    }
    const active = await fixture.admin.rpc("get_active_simulation_attempt", identity(user));
    expect(active.error).toBeNull(); expect(active.data).toBeNull();
  });
  test("ownership, grants, journey gate and strict CRM are enforced by SQL", async () => {
    const user = fixture.users[2]; const version = await prepare(user);
    const result = await fixture.admin.rpc("start_simulation_attempt", params(user, version));
    expect(result.error).toBeNull(); const id = result.data.attempt.id;
    const stolen = await fixture.admin.rpc("read_simulation_attempt", { ...identity(fixture.users[1]), p_session_id: id });
    expect(stolen.data).toBeNull();
    const nullStart = await fixture.admin.rpc("start_simulation_attempt", { ...params(user, version), p_expected_journey_version: null });
    expect(nullStart.data?.code).toBe("state-conflict");
    const nullCrm = await fixture.admin.rpc("patch_simulation_crm", { ...identity(user), p_session_id: id, p_request_id: randomUUID(), p_expected_crm_version: null, p_patch: { notes: "No mutation" } });
    expect(nullCrm.data?.code).toBe("state-conflict");
    const publicRead = await user.client.from("simulation_sessions").select("id,patience_current").eq("id", id);
    expect(publicRead.error).toBeNull(); expect(publicRead.data).toHaveLength(1);
    for (const column of ["attempt_seed", "persona_context"]) {
      expect((await user.client.from("simulation_sessions").select(column).eq("id", id)).error).not.toBeNull();
    }
    expect((await user.client.rpc("start_simulation_attempt", params(user, version))).error).not.toBeNull();
    expect((await user.client.schema("private").from("simulation_session_context").select("*")).error).not.toBeNull();
    const patch = { ...identity(user), p_session_id: id, p_request_id: randomUUID(), p_expected_crm_version: 0, p_patch: { currentPatience: 100 } };
    expect((await fixture.admin.rpc("patch_simulation_crm", patch)).error).not.toBeNull();
    const accepted = await fixture.admin.rpc("patch_simulation_crm", { ...patch, p_patch: { pain: "Dificuldade de implantação" } });
    expect(accepted.error).toBeNull(); expect(accepted.data.attempt).toMatchObject({ patience: 70, crmVersion: 1 });
    expect((await fixture.admin.rpc("start_simulation_attempt", { ...params(user, version), p_phase: "boss" })).error).not.toBeNull();
    const legacy = await fixture.admin.rpc("ensure_owned_simulation_session", { ...identity(user), p_session_id: id, p_level_id: 1, p_phase: "simulation", p_current_patience: 100, p_crm_state: {}, p_attempt_seed: null, p_persona_context: {} });
    expect(legacy.error).not.toBeNull();
    const n0Version = await prepare(fixture.users[3], 0);
    const n0 = await fixture.admin.rpc("start_simulation_attempt", params(fixture.users[3], n0Version));
    expect(n0.error).not.toBeNull();
  });
});
function identity(user: User) { return { p_user_id: user.id, p_tenant_id: user.tenantId }; }
function params(user: User, version: number, requestId = randomUUID()) { return { ...identity(user), p_request_id: requestId, p_expected_journey_version: version, p_phase: "simulation" }; }
async function prepare(user: User, level = 1) {
  const row = await fixture.admin.from("user_journey").upsert({ user_id: user.id, tenant_id: user.tenantId, current_level: level, phase: level === 0 ? "briefing" : "simulation", completed_levels: level === 0 ? [] : [0] }, { onConflict: "tenant_id,user_id" }).select("version").single();
  expect(row.error).toBeNull(); return row.data!.version;
}

async function prepareStartedAttempt(user: User) {
  const version = await prepare(user);
  const started = await fixture.admin.rpc("start_simulation_attempt", params(user, version));
  expect(started.error).toBeNull();
  return { version, id: started.data.attempt.id };
}
