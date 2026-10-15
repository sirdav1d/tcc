import { arenaRpc } from "../support/arena-rpc";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  cleanupIsolatedFixture,
  createIsolatedFixture,
  type TestFixture,
} from "../support/fixtures";

let fixture: TestFixture;
type User = TestFixture["users"][number];

test.describe("server-owned N5 passive clock", () => {
  test.beforeAll(async () => {
    fixture = await createIsolatedFixture();
  });

  test.afterAll(async () => {
    if (fixture) await cleanupIsolatedFixture(fixture);
  });

  test("pauses provider time, expires once after a closed tab, and applies boss recovery", async () => {
    const user = fixture.users[0];
    const attempt = await startBossAttempt(user);
    await setClock(attempt.id, {
      active_elapsed_ms: 10_000,
      clock_started_at: new Date().toISOString(),
    });

    const turn = await arenaRpc(fixture, "reserve_simulation_turn", {
      ...identity(user),
      p_session_id: attempt.id,
      p_request_id: randomUUID(),
      p_expected_state_version: attempt.stateVersion,
      p_message: "Qual é a urgência para resolver isso?",
      p_model: "groq/synthetic",
      p_lease_ms: 60_000,
    });
    expect(turn).toMatchObject({
      kind: "reserved",
      attempt: { patience: 69, clockPaused: true },
    });

    const pausedBefore = await sessionClock(attempt.id);
    await setClock(attempt.id, { clock_started_at: "2000-01-01T00:00:00Z" });
    const pausedAfter = await arenaRpc(fixture, "sync_simulation_clock", {
      ...identity(user),
      p_session_id: attempt.id,
    });
    expect(pausedAfter).toMatchObject({
      attempt: { patience: 69, clockPaused: true },
      journey: { currentLevel: 5, phase: "boss" },
    });
    expect(await sessionClock(attempt.id)).toMatchObject({
      active_elapsed_ms: pausedBefore.active_elapsed_ms,
      passive_patience_loss: 1,
    });

    await arenaRpc(fixture, "cancel_uninvoked_ai_attempt", {
      ...identity(user),
      p_attempt_id: turn.attemptId,
    });
    await arenaRpc(fixture, "fail_simulation_turn", {
      ...identity(user),
      p_turn_id: turn.turnId,
    });

    await setClock(attempt.id, {
      active_elapsed_ms: 700_000,
      clock_started_at: "2000-01-01T00:00:00Z",
      clock_paused: false,
    });
    const expired = await arenaRpc(fixture, "read_simulation_attempt", {
      ...identity(user),
      p_session_id: attempt.id,
    });
    expect(expired).toMatchObject({
      patience: 0,
      status: "game_over",
      clockPaused: true,
    });

    const journey = await journeyFor(user);
    expect(journey).toMatchObject({
      current_level: 5,
      phase: "simulation",
      recovery_wins_needed: 2,
      consecutive_simulation_wins: 0,
    });
    expect(journey.boss_fights_unlocked[5]).toBe(false);
    expect(await passiveLossEvents(attempt.id)).toHaveLength(1);

    const replay = await arenaRpc(fixture, "sync_simulation_clock", {
      ...identity(user),
      p_session_id: attempt.id,
    });
    expect(replay).toMatchObject({
      attempt: {
        patience: 0,
        status: "game_over",
        stateVersion: expired.stateVersion,
      },
      journey: {
        currentLevel: 5,
        phase: "simulation",
        recoveryWinsNeeded: 2,
      },
    });
    expect((await journeyFor(user)).version).toBe(journey.version);
    expect(await passiveLossEvents(attempt.id)).toHaveLength(1);
  });

  test("reload expires elapsed time without a next message and never invokes a provider", async () => {
    const user = fixture.users[1];
    const attempt = await startBossAttempt(user);
    await setClock(attempt.id, {
      active_elapsed_ms: 700_000,
      clock_started_at: "2000-01-01T00:00:00Z",
    });

    const reloaded = await arenaRpc(fixture, "get_active_simulation_attempt", identity(user));
    expect(reloaded).toMatchObject({ status: "game_over", patience: 0 });
    const attempts = await fixture.admin
      .from("ai_generation_attempts")
      .select("id")
      .eq("related_session_id", attempt.id);
    expect(attempts.error).toBeNull();
    expect(attempts.data).toEqual([]);
  });

  test("does not apply passive pressure outside the N5 boss", async () => {
    const user = fixture.users[2];
    const attempt = await startSimulationAttempt(user, 4);
    await setClock(attempt.id, {
      active_elapsed_ms: 700_000,
      clock_started_at: "2000-01-01T00:00:00Z",
    });

    const synchronized = await arenaRpc(fixture, "sync_simulation_clock", {
      ...identity(user),
      p_session_id: attempt.id,
    });
    expect(synchronized).toMatchObject({
      attempt: {
        status: "active",
        patience: 70,
        stateVersion: attempt.stateVersion,
      },
    });
    expect((await sessionClock(attempt.id)).passive_patience_loss).toBe(0);
  });

  test("preserves elapsed time and patience for an already terminal N5 boss", async () => {
    const user = fixture.users[3];
    const attempt = await startBossAttempt(user);
    await setClock(attempt.id, {
      status: "completed",
      patience_current: 47,
      active_elapsed_ms: 321_000,
      passive_clock_baseline_ms: 0,
      passive_patience_loss: 0,
      clock_paused: true,
      completed_at: new Date().toISOString(),
    });

    const historical = await arenaRpc(fixture, "read_simulation_attempt", {
      ...identity(user),
      p_session_id: attempt.id,
    });
    expect(historical).toMatchObject({
      status: "completed",
      patience: 47,
      activeElapsedMs: 321_000,
    });
  });
});

function identity(user: User) {
  return { p_user_id: user.id, p_tenant_id: user.tenantId };
}


async function startSimulationAttempt(user: User, level: number) {
  const created = await fixture.admin
    .from("user_journey")
    .upsert({
      tenant_id: user.tenantId,
      user_id: user.id,
      current_level: 0,
      phase: "briefing",
      completed_levels: [],
      boss_fights_unlocked: {},
    }, { onConflict: "tenant_id,user_id" })
    .select("version")
    .single();
  expect(created.error).toBeNull();
  return startAtJourneyState(user, {
      current_level: level,
      phase: "simulation",
      completed_levels: [0],
      recovery_wins_needed: 0,
      consecutive_simulation_wins: 0,
    }, "simulation");
}

async function startBossAttempt(user: User) {
  await startSimulationAttempt(user, 5);
  const active = await fixture.admin
    .from("simulation_sessions")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();
  expect(active.error).toBeNull();
  const completed = await fixture.admin
    .from("simulation_sessions")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      clock_paused: true,
    })
    .eq("id", active.data!.id);
  expect(completed.error).toBeNull();
  return startAtJourneyState(user, {
      phase: "boss",
      boss_fights_unlocked: {
        0: false,
        1: false,
        2: false,
        3: false,
        4: false,
        5: true,
      },
    }, "boss");
}

async function setClock(sessionId: string, values: Record<string, unknown>) {
  const result = await fixture.admin
    .from("simulation_sessions")
    .update(values)
    .eq("id", sessionId);
  expect(result.error).toBeNull();
}

async function sessionClock(sessionId: string) {
  const result = await fixture.admin
    .from("simulation_sessions")
    .select(
      "active_elapsed_ms,clock_started_at,clock_paused,passive_patience_loss,state_version,patience_current,status"
    )
    .eq("id", sessionId)
    .single();
  expect(result.error).toBeNull();
  return result.data!;
}

async function journeyFor(user: User) {
  const result = await fixture.admin
    .from("user_journey")
    .select(
      "version,current_level,phase,boss_fights_unlocked,recovery_wins_needed,consecutive_simulation_wins"
    )
    .eq("user_id", user.id)
    .eq("tenant_id", user.tenantId)
    .single();
  expect(result.error).toBeNull();
  return result.data!;
}

async function passiveLossEvents(sessionId: string) {
  const result = await fixture.admin
    .from("telemetry_xapi")
    .select("xapi_statement")
    .eq("session_id", sessionId);
  expect(result.error).toBeNull();
  return result.data!.filter(
    ({ xapi_statement }) =>
      xapi_statement.verb?.id === "lost-simulation" &&
      xapi_statement.result?.extensions?.reason === "passive-clock-expired"
  );
}

async function startAtJourneyState(user: User, state: Record<string, unknown>, phase: "simulation" | "boss") {
  const journey = await fixture.admin.from("user_journey").update(state)
    .eq("user_id", user.id).eq("tenant_id", user.tenantId).select("version").single();
  expect(journey.error).toBeNull();
  return (await arenaRpc(fixture, "start_simulation_attempt", {
    ...identity(user), p_request_id: randomUUID(),
    p_expected_journey_version: journey.data!.version, p_phase: phase,
  })).attempt;
}
