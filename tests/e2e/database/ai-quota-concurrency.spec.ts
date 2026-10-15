import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
let fixture: TestFixture;
test.describe("arena quota atomic admission", () => {
 test.beforeAll(async () => { fixture = await createIsolatedFixture(); });
 test.afterAll(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });
 test("zero quota after an expired settled lease leaves session journey CRM turns telemetry identical", async () => {
  const user=fixture.users[0]; const input=await prepare(user);
  const stale=await rpc("reserve_simulation_turn",input);
  await settle(user,stale.attemptId);
  expect((await fixture.admin.from("simulation_turns").update({expires_at:"2000-01-01T00:00:00Z"}).eq("id",stale.turnId)).error).toBeNull();
  // Reconciliation happens during a sync, never as a side effect of the quota rejection.
  await rpc("read_simulation_attempt",{...identity(user),p_session_id:input.p_session_id});
  await rpc("update_personal_ai_limit", { ...identity(user), p_limit: 0 });
  const before=await snapshot(user.id);
  const rejected=await rpc("reserve_simulation_turn",{...input,p_request_id:randomUUID()});
  expect(rejected).toMatchObject({ kind:"rejected",code:"ai-limit-reached",limit:0 });
  expect(await snapshot(user.id)).toEqual(before);
 });
 test("global quota mutex races arena with N0/configuration and counts safe fallback separately", async () => {
  const user=fixture.users[1]; const input=await prepare(user); const otherId=randomUUID();
  const results=await Promise.all([
   rpc("reserve_simulation_turn",input),
   rpc("admit_ai_attempt", { ...identity(user),p_attempt_id:otherId,p_model:"groq/configuration",p_activity:"tenant-configuration",p_session_id:null,p_lease_ms:60000 }),
  ]);
  expect(results.filter(r=>r.kind==="reserved"||r.admitted===true)).toHaveLength(1);
  if(results[1].admitted) await rpc("cancel_uninvoked_ai_attempt",{...identity(user),p_attempt_id:otherId});
  const turn=results[0].kind==="reserved"?results[0]:await rpc("reserve_simulation_turn",input);
  const fallback={...identity(user),p_turn_id:turn.turnId,p_attempt_id:randomUUID(),p_model:"openrouter/vendor/model:free",p_lease_ms:60000};
  expect((await fixture.admin.rpc("admit_simulation_fallback",fallback)).error).not.toBeNull();
  await settle(user,turn.attemptId);
  expect((await rpc("admit_simulation_fallback",fallback)).admitted).toBe(true);
  await settle(user,fallback.p_attempt_id);
  const usage=await fixture.admin.from("ai_usage").select("related_turn_id,prompt_tokens,completion_tokens").eq("user_id",user.id);
  expect(usage.error).toBeNull(); expect(usage.data).toHaveLength(2);
  expect(usage.data?.every(row=>row.related_turn_id===turn.turnId)).toBe(true);
  await rpc("fail_simulation_turn",{...identity(user),p_turn_id:turn.turnId});
 });
 test("expired uncertain usage never becomes balance or enables fallback", async () => {
  const user=fixture.users[2]; const input=await prepare(user);
  const turn=await rpc("reserve_simulation_turn",input);
  expect((await fixture.admin.from("ai_generation_attempts").update({expires_at:"2000-01-01T00:00:00Z"}).eq("id",turn.attemptId)).error).toBeNull();
  const result=await rpc("admit_ai_attempt",{...identity(user),p_attempt_id:randomUUID(),p_model:"groq/n0",p_activity:"level-zero-examples",p_session_id:null,p_lease_ms:60000});
  expect(result.code).toBe("ai-usage-pending");
  expect((await fixture.admin.rpc("admit_simulation_fallback",{...identity(user),p_turn_id:turn.turnId,p_attempt_id:randomUUID(),p_model:"groq/fallback",p_lease_ms:60000})).error).not.toBeNull();
  const usage=await fixture.admin.from("ai_usage").select("id").eq("user_id",user.id);
  expect(usage.data).toEqual([]);
  await settle(user,turn.attemptId);
  await rpc("fail_simulation_turn",{...identity(user),p_turn_id:turn.turnId});
 });
});
type User=TestFixture["users"][number];
function identity(user:User){return {p_user_id:user.id,p_tenant_id:user.tenantId};}
async function rpc(name:string,input:Record<string,unknown>){const r=await fixture.admin.rpc(name,input);expect(r.error,name).toBeNull();return r.data;}
async function prepare(user:User){
 const j=await fixture.admin.from("user_journey").upsert({user_id:user.id,tenant_id:user.tenantId,current_level:1,phase:"simulation",completed_levels:[0]},{onConflict:"tenant_id,user_id"}).select("version").single();expect(j.error).toBeNull();
 const s=await rpc("start_simulation_attempt",{...identity(user),p_request_id:randomUUID(),p_expected_journey_version:j.data!.version,p_phase:"simulation"});
 return {...identity(user),p_session_id:s.attempt.id,p_request_id:randomUUID(),p_expected_state_version:0,p_message:"Quais desafios?",p_model:"groq/synthetic",p_lease_ms:60000};
}
async function settle(user:User,id:string){await rpc("settle_ai_attempt",{...identity(user),p_attempt_id:id,p_prompt_tokens:31,p_completion_tokens:13,p_estimated_cost_usd:null,p_duration_ms:15,p_ttfb_ms:4});}
async function snapshot(userId:string){
 const tables=["simulation_sessions","user_journey","simulation_turns","telemetry_xapi","ai_generation_attempts","ai_usage"];
 return Promise.all(tables.map(async table=>{const r=await fixture.admin.from(table).select("*").eq("user_id",userId).order("id");expect(r.error).toBeNull();return r.data;}));
}
