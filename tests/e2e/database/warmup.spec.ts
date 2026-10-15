import { randomUUID } from "node:crypto";
import { test,expect } from "@playwright/test";
import { createIsolatedFixture,cleanupIsolatedFixture,type TestFixture } from "../support/fixtures";
let fixture:TestFixture;
test.describe("deterministic warmup persistence",()=>{
  test.beforeAll(async()=>{fixture=await createIsolatedFixture();});
  test.afterAll(async()=>{if(fixture) await cleanupIsolatedFixture(fixture);});
  test("concurrent completions are idempotent and create no arena, usage or simulation event",async()=>{
    const user=fixture.users[0];const identity={p_tenant_id:user.tenantId,p_user_id:user.id};
    const setup=await fixture.admin.from("user_journey").upsert({tenant_id:user.tenantId,user_id:user.id,current_level:1,phase:"warmup",completed_levels:[0]},{onConflict:"tenant_id,user_id"});expect(setup.error).toBeNull();
    const before=await fixture.admin.rpc("read_journey_v2",identity);expect(before.error).toBeNull();
    const input={...identity,p_level_id:1,p_expected_version:before.data.version,p_rule_version:"warmup-v1"};
    const denied=await user.client.rpc("complete_warmup_v1",input);expect(denied.error).not.toBeNull();
    const completions=await Promise.all([1,2].map(()=>fixture.admin.rpc("complete_warmup_v1",input)));
    for(const result of completions) expect(result.error).toBeNull();
    expect(completions.map(r=>r.data.alreadyCompleted).sort()).toEqual([false,true]);
    expect(completions[0].data.journey).toEqual(completions[1].data.journey);
    expect(completions[0].data.journey).toMatchObject({phase:"warmup",version:before.data.version+1,warmupCompletedLevels:[1]});
    for(const table of ["simulation_sessions","ai_usage","telemetry_xapi"]) {
      const records=await fixture.admin.from(table).select("id").eq("user_id",user.id);expect(records.error).toBeNull();expect(records.data).toHaveLength(0);
    }
    const moved=await fixture.admin.rpc("transition_journey_v2",{...identity,p_level_id:1,p_phase:"simulation",p_expected_version:completions[0].data.journey.version,p_admin_override:false});
    expect(moved.error).toBeNull();expect(moved.data.journey.phase).toBe("simulation");
    const replay=await fixture.admin.rpc("complete_warmup_v1",input);expect(replay.data.journey).toEqual(moved.data.journey);
  });
  test("phase, level, version and tenant guards leave preparation untouched",async()=>{
    const user=fixture.users[1];const identity={p_tenant_id:user.tenantId,p_user_id:user.id};
    const setup=await fixture.admin.from("user_journey").upsert({tenant_id:user.tenantId,user_id:user.id,current_level:2,phase:"briefing",completed_levels:[0,1]},{onConflict:"tenant_id,user_id"});expect(setup.error).toBeNull();
    const before=await fixture.admin.rpc("read_journey_v2",identity);expect(before.error).toBeNull();
    const completion=await fixture.admin.rpc("complete_warmup_v1",{...identity,p_level_id:2,p_expected_version:before.data.version,p_rule_version:"warmup-v1"});expect(completion.data.code).toBe("state-conflict");
    for(const state of [{current_level:0,phase:"simulation"},{current_level:2,phase:"briefing"},{current_level:2,phase:"warmup"}]) {
      expect((await fixture.admin.from("user_journey").update(state).eq("user_id",user.id)).error).toBeNull();
      const result=await fixture.admin.rpc("reserve_simulation_turn",{...identity,p_session_id:randomUUID(),p_request_id:randomUUID(),p_expected_state_version:0,p_message:"Manual",p_model:"groq/test",p_lease_ms:60000});
      expect(result.error).toBeNull();expect(result.data).toMatchObject({kind:"rejected",code:"state-conflict"});
    }
    const current=await fixture.admin.rpc("read_journey_v2",identity);
    for(const override of [{p_level_id:1},{p_expected_version:current.data.version+1},{p_rule_version:"forged"},{p_tenant_id:fixture.users[2].tenantId}]) {
      const result=await fixture.admin.rpc("complete_warmup_v1",{...identity,p_level_id:2,p_expected_version:current.data.version,p_rule_version:"warmup-v1",...override});
      expect(Boolean(result.error) || result.data?.code==="state-conflict").toBe(true);
    }
    const after=await fixture.admin.rpc("read_journey_v2",identity);expect(after.data).toEqual(current.data);
  });
});
