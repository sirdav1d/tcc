import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { createIsolatedFixture, cleanupIsolatedFixture, type TestFixture } from "../support/fixtures";
let fixture: TestFixture;
type User = TestFixture["users"][number];
function identity(user: User) { return { p_tenant_id: user.tenantId, p_user_id: user.id }; }
async function rpc(name: string, input: Record<string, unknown>) {
  const { data, error } = await fixture.admin.rpc(name, input);
  expect(error).toBeNull();
  return data;
}
async function journey(user: User) { return rpc("read_journey_v2", identity(user)); }
async function reset(user: User, state: Record<string, unknown> = {}) {
  const result = await fixture.admin.from("user_journey").upsert({ tenant_id: user.tenantId, user_id: user.id,
    current_level: 0, phase: "briefing", completed_levels: [], boss_fights_unlocked: {}, ...state }, { onConflict: "tenant_id,user_id" });
  expect(result.error).toBeNull();
  return journey(user);
}
function telemetry(user: User) {
  return [{ actor: { objectType: "Agent", account: { name: user.id } }, verb: { id: "completed-level-zero" },
    object: { id: "level-0-foundations" }, context: { extensions: { tenantId: user.tenantId, userId: user.id } }, result: { success: true } }];
}
function phaseInput(user: User, version: number, phase: string, extra = {}) {
  return { ...identity(user), p_expected_version: version, p_level_id: 1, p_phase: phase, p_admin_override: false, ...extra };
}
test.describe("journey v2 concurrency", () => {
  test.beforeAll(async () => { fixture = await createIsolatedFixture(); });
  test.afterAll(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });
  test("N0 racing UUIDs advance once, return the actual journey and never create an arena", async () => {
    const user = fixture.users[0]; const initial = await reset(user);
    const results = await Promise.all([randomUUID(),randomUUID()].map((request) => rpc("complete_level_zero_v2", {
      ...identity(user), p_request_id: request, p_expected_version: initial.version, p_telemetry: telemetry(user),
    })));
    expect(results.filter((r) => r.alreadyCompleted)).toHaveLength(1);
    expect(results[0].journey).toEqual(results[1].journey);
    expect(results[0].journey).toMatchObject({ version: initial.version+1, currentLevel: 1, completedLevels: [0], warmupCompletedLevels: [] });
    expect(results[0].journey.bossFightsUnlocked[1]).toBe(false);
    const events = await fixture.admin.from("telemetry_xapi").select("id,session_id").eq("user_id",user.id);
    expect(events.error).toBeNull(); expect(events.data).toHaveLength(1); expect(events.data?.[0].session_id).toBeNull();
    const sessions = await fixture.admin.from("simulation_sessions").select("id").eq("user_id",user.id);
    expect(sessions.error).toBeNull(); expect(sessions.data).toHaveLength(0);
    const advanced = await fixture.admin.from("user_journey").update({ current_level: 3, completed_levels: [0,1,2] }).eq("user_id",user.id);
    expect(advanced.error).toBeNull();
    const replay = await rpc("complete_level_zero_v2", { ...identity(user),p_request_id:randomUUID(),p_expected_version:initial.version,p_telemetry:telemetry(user) });
    expect(replay).toMatchObject({ alreadyCompleted:true,journey:{currentLevel:3,completedLevels:[0,1,2]} });
  });
  test("SDR follows briefing, cannot skip warmup evidence or claim admin override", async () => {
    const user=fixture.users[1]; const initial=await reset(user,{current_level:1,completed_levels:[0]});
    const denied=await rpc("transition_journey_v2",phaseInput(user,initial.version,"simulation"));
    expect(denied.code).toBe("state-conflict"); expect(denied.journey).toEqual(initial);
    const warmup=await rpc("transition_journey_v2",phaseInput(user,initial.version,"warmup"));
    expect(warmup.journey).toMatchObject({phase:"warmup",version:initial.version+1});
    const ungraded=await rpc("transition_journey_v2",phaseInput(user,warmup.journey.version,"simulation"));
    expect(ungraded.code).toBe("state-conflict"); expect(ungraded.journey).toEqual(warmup.journey);
    const override=await fixture.admin.rpc("transition_journey_v2",phaseInput(user,warmup.journey.version,"boss",{p_admin_override:true}));
    expect(override.error).not.toBeNull();
    const publicRead=await user.client.rpc("read_journey_v2",identity(user));
    expect(publicRead.error).not.toBeNull();
    const forged=await fixture.admin.rpc("read_journey_v2",{...identity(user),p_tenant_id:fixture.users[2].tenantId});
    expect(forged.error).not.toBeNull();
  });
  test("explicit admin override preserves completed levels and rejects stale versions", async () => {
    const user=fixture.users[2];const initial=await reset(user,{current_level:3,completed_levels:[0,1,2]});
    const moved=await rpc("transition_journey_v2",phaseInput(user,initial.version,"briefing",{p_admin_override:true,p_level_id:2}));
    expect(moved.journey).toMatchObject({currentLevel:2,completedLevels:[0,1,2],version:initial.version+1});
    const stale=await rpc("transition_journey_v2",phaseInput(user,initial.version,"warmup",{p_admin_override:true,p_level_id:2}));
    expect(stale.code).toBe("state-conflict");expect(stale.journey).toEqual(moved.journey);
    const boss=await rpc("transition_journey_v2",phaseInput(user,moved.journey.version,"boss",{p_admin_override:true,p_level_id:2}));
    const attempt=await rpc("start_simulation_attempt",{...identity(user),p_request_id:randomUUID(),p_expected_journey_version:boss.journey.version,p_phase:"boss"});
    expect(attempt.attempt).toMatchObject({phase:"boss",levelId:2});
  });
  test("pending B02 turn blocks phase even after usage settlement releases its technical mutex", async () => {
    const user=fixture.users[3]; const initial=await reset(user,{current_level:1,phase:"simulation",completed_levels:[0],boss_fights_unlocked:{1:true}});
    const prior=await fixture.admin.from("simulation_sessions").insert({tenant_id:user.tenantId,user_id:user.id,level_id:1,phase:"simulation",status:"completed",completed_at:new Date().toISOString()});
    expect(prior.error).toBeNull();
    const started=await rpc("start_simulation_attempt",{...identity(user),p_request_id:randomUUID(),p_expected_journey_version:initial.version,p_phase:"simulation"});
    const turn=await rpc("reserve_simulation_turn",{...identity(user),p_session_id:started.attempt.id,p_request_id:randomUUID(),p_expected_state_version:0,p_message:"Qual o perfil da equipe?",p_model:"groq/test",p_lease_ms:60000});
    expect(turn.kind).toBe("reserved");
    await rpc("settle_ai_attempt",{...identity(user),p_attempt_id:turn.attemptId,p_prompt_tokens:2,p_completion_tokens:3,p_estimated_cost_usd:0,p_duration_ms:1,p_ttfb_ms:1});
    const conflict=await rpc("transition_journey_v2",phaseInput(user,initial.version,"boss"));
    expect(conflict.code).toBe("state-conflict");expect(conflict.journey).toEqual(initial);
    const stored=await fixture.admin.from("simulation_sessions").select("status,state_version").eq("id",started.attempt.id).single();
    expect(stored.data).toEqual({status:"active",state_version:0});
    await rpc("fail_simulation_turn",{...identity(user),p_turn_id:turn.turnId});
    expect((await rpc("transition_journey_v2",phaseInput(user,initial.version,"boss"))).journey.phase).toBe("boss");
    expect((await fixture.admin.from("ai_usage").select("id").eq("id",turn.attemptId)).data).toHaveLength(1);
  });
});
