import { arenaRpc } from "../support/arena-rpc";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
import { simulationEvaluation } from "../support/simulation-turn-data";
let fixture: TestFixture;
type User = TestFixture["users"][number];
test.describe("simulation turn persistence", () => {
  test.beforeAll(async () => { fixture = await createIsolatedFixture(); });
  test.afterAll(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });
  test("two messages share session; replay survives lost commit response and preserves concurrent CRM", async () => {
    const user = fixture.users[0]; const session = await start(user);
    const firstInput = reserveInput(user, session.id, 0);
    const first = await arenaRpc(fixture, "reserve_simulation_turn", firstInput);
    expect(first.kind).toBe("reserved");
    await settle(user, first.attemptId);
    const patch = await arenaRpc(fixture, "patch_simulation_crm", { ...identity(user), p_session_id: session.id, p_request_id: randomUUID(), p_expected_crm_version: 0, p_patch: { notes: "Accepted during generation" } });
    expect(patch.attempt.crmVersion).toBe(1);
    const committed = await arenaRpc(fixture, "commit_simulation_turn", commitInput(user, first));
    expect(committed.result.attempt).toMatchObject({ id: session.id, stateVersion: 1, crmVersion: 1, crm: { notes: "Accepted during generation" } });
    expect(committed.result.attempt.messages).toHaveLength(2);
    const replay = await arenaRpc(fixture, "reserve_simulation_turn", firstInput);
    expect(replay).toEqual({ kind: "replay", result: committed.result });
    const second = await arenaRpc(fixture, "reserve_simulation_turn", reserveInput(user, session.id, 1));
    expect(second.attempt.messages).toHaveLength(2);
    expect(second.crmSnapshot.notes).toBe("Accepted during generation");
    await settle(user, second.attemptId);
    const final = await arenaRpc(fixture, "commit_simulation_turn", commitInput(user, second));
    expect(final.result.attempt.messages).toHaveLength(4);
    expect(final.result.journey.version).toBe(first.journey.version + 2);
    expect(await arenaRpc(fixture, "reserve_simulation_turn", firstInput)).toEqual(replay);
    const duplicateCommit = await arenaRpc(fixture, "commit_simulation_turn", commitInput(user, first));
    expect(duplicateCommit).toEqual(committed);
    const conflict = await arenaRpc(fixture, "reserve_simulation_turn", { ...firstInput, p_message: "Different payload" });
    expect(conflict.code).toBe("state-conflict");
    const usage = await fixture.admin.from("ai_usage").select("id,related_turn_id,related_session_id,session_id,provider").eq("user_id", user.id);
    expect(usage.error).toBeNull(); expect(usage.data).toHaveLength(2);
    expect(usage.data?.every((row) => row.session_id === null && row.related_session_id === session.id && row.related_turn_id && row.provider !== "accounting-marker")).toBe(true);
  });
  test("concurrent turns admit one, keep mutex after settlement and block restart/journey writes", async () => {
    const user = fixture.users[1]; const session = await start(user);
    const inputs = [reserveInput(user, session.id, 0), reserveInput(user, session.id, 0)];
    const results = await Promise.all(inputs.map((input) => arenaRpc(fixture, "reserve_simulation_turn", input)));
    expect(results.filter((r) => r.kind === "reserved")).toHaveLength(1);
    expect(results.filter((r) => r.code === "state-conflict")).toHaveLength(1);
    const turn = results.find((r) => r.kind === "reserved");
    await settle(user, turn.attemptId);
    const restart = await arenaRpc(fixture, "start_simulation_attempt", { ...identity(user), p_request_id: randomUUID(), p_expected_journey_version: turn.journey.version,
      p_phase: "simulation", p_restart_session_id: session.id, p_expected_state_version: 0 });
    expect(restart.code).toBe("state-conflict");
    const journey = await fixture.admin.from("user_journey").update({ phase: "warmup" }).eq("user_id", user.id);
    expect(journey.error).not.toBeNull();
    const conflict = await arenaRpc(fixture, "commit_simulation_turn", { ...commitInput(user, turn), p_expected_state_version: null });
    expect(conflict.code).toBe("state-conflict");
    const state = await fixture.admin.from("simulation_turns").select("status").eq("id", turn.turnId).single();
    expect(state.data?.status).toBe("failed");
    expect((await fixture.admin.from("ai_usage").select("id").eq("id", turn.attemptId)).data).toHaveLength(1);
  });
  test("settle to commit crash closes expired turn without a second invocation; uncertain stays paused", async () => {
    const user = fixture.users[2]; const session = await start(user);
    const input = reserveInput(user, session.id, 0); const turn = await arenaRpc(fixture, "reserve_simulation_turn", input);
    await settle(user, turn.attemptId);
    expect((await fixture.admin.from("simulation_turns").update({ expires_at: "2000-01-01T00:00:00Z" }).eq("id", turn.turnId)).error).toBeNull();
    // A reload has no guarantee that the browser still has the original request id.
    // Recovery must therefore be driven by the persisted session and its settled lease.
    const recovered = await arenaRpc(fixture, "read_simulation_attempt", { ...identity(user), p_session_id: session.id });
    expect(recovered.clockPaused).toBe(false);
    expect((await fixture.admin.from("simulation_turns").select("status").eq("id", turn.turnId).single()).data?.status).toBe("failed");
    const nextInput = reserveInput(user, session.id, 0); const next = await arenaRpc(fixture, "reserve_simulation_turn", nextInput);
    await arenaRpc(fixture, "mark_ai_attempt_uncertain", { ...identity(user), p_attempt_id: next.attemptId });
    await arenaRpc(fixture, "fail_simulation_turn", { ...identity(user), p_turn_id: next.turnId });
    const view = await arenaRpc(fixture, "read_simulation_attempt", { ...identity(user), p_session_id: session.id });
    expect(view.clockPaused).toBe(true); expect(view.messages).toHaveLength(0);
    expect((await arenaRpc(fixture, "reserve_simulation_turn", nextInput)).kind).toBe("rejected");
    // Real late usage reconciliation, never fabricated zero.
    await settle(user, next.attemptId);
    await arenaRpc(fixture, "fail_simulation_turn", { ...identity(user), p_turn_id: next.turnId });
    const after = await arenaRpc(fixture, "read_simulation_attempt", { ...identity(user), p_session_id: session.id });
    expect(after.clockPaused).toBe(false);
  });
  test("terminal won closes the attempt independently of level completion", async () => {
    const user = fixture.users[0];
    const active = await arenaRpc(fixture, "get_active_simulation_attempt", identity(user));
    const turn = await arenaRpc(fixture, "reserve_simulation_turn", reserveInput(user, active.id, active.stateVersion));
    await settle(user, turn.attemptId);
    const invalid = await fixture.admin.rpc("commit_simulation_turn", { ...commitInput(user, turn), p_terminal_outcome: null });
    expect(invalid.error).not.toBeNull();
    const before = await fixture.admin.from("simulation_turns").select("status").eq("id", turn.turnId).single();
    expect(before.data?.status).toBe("reserved");
    const committed = await arenaRpc(fixture, "commit_simulation_turn", { ...commitInput(user, turn), p_terminal_outcome: "won" });
    expect(committed.result.attempt.status).toBe("completed");
    expect(committed.result.evaluation.levelCompleted).toBe(false);
    expect(committed.result.journey.currentLevel).toBe(1);
  });
  test("ownership and public grants reject forged turns and relation bypass", async () => {
    const user = fixture.users[3]; const session = await start(user);
    const input = reserveInput(user, session.id, 0);
    expect((await user.client.rpc("reserve_simulation_turn", input)).error).not.toBeNull();
    expect((await fixture.admin.rpc("reserve_simulation_turn", { ...input, ...identity(fixture.users[0]) })).error).not.toBeNull();
    const turn = await arenaRpc(fixture, "reserve_simulation_turn", input);
    expect((await fixture.admin.from("ai_generation_attempts").update({ related_session_id: null }).eq("id", turn.attemptId)).error).not.toBeNull();
    await arenaRpc(fixture, "cancel_uninvoked_ai_attempt", { ...identity(user), p_attempt_id: turn.attemptId });
    await arenaRpc(fixture, "fail_simulation_turn", { ...identity(user), p_turn_id: turn.turnId });
  });
});
function identity(user: User) { return { p_user_id: user.id, p_tenant_id: user.tenantId }; }
async function start(user: User) {
  const j = await fixture.admin.from("user_journey").upsert({ user_id: user.id, tenant_id: user.tenantId, current_level: 1, phase: "simulation", completed_levels: [0] }, { onConflict: "tenant_id,user_id" }).select("version").single();
  expect(j.error).toBeNull();
  return (await arenaRpc(fixture, "start_simulation_attempt", { ...identity(user), p_request_id: randomUUID(), p_expected_journey_version: j.data!.version, p_phase: "simulation" })).attempt;
}
function reserveInput(user: User, sessionId: string, version: number) { return { ...identity(user), p_session_id: sessionId, p_request_id: randomUUID(), p_expected_state_version: version, p_message: "Como funciona a operação?", p_model: "groq/synthetic", p_lease_ms: 60000 }; }
async function settle(user: User, attemptId: string) { return arenaRpc(fixture, "settle_ai_attempt", { ...identity(user), p_attempt_id: attemptId, p_prompt_tokens: 17, p_completion_tokens: 9, p_estimated_cost_usd: null, p_duration_ms: 25, p_ttfb_ms: 12 }); }
function commitInput(user: User, turn: { turnId: string; journey: { version: number }; attempt: { stateVersion: number }; context: { pedagogyState: unknown } }) { return { ...identity(user), p_turn_id: turn.turnId, p_expected_journey_version: turn.journey.version, p_expected_state_version: turn.attempt.stateVersion, p_terminal_outcome: "active", p_evaluation: simulationEvaluation, p_journey: turn.journey, p_pedagogy_state: turn.context.pedagogyState, p_telemetry: [] }; }
