import { arenaRpc } from "../support/arena-rpc";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
let fixture: TestFixture;
test.beforeAll(async()=>{fixture=await createIsolatedFixture();});
test.afterAll(async()=>{if(fixture)await cleanupIsolatedFixture(fixture);});
test("CRM patch emits one accepted field event, replays atomically, and never resets patience or seed",async()=>{
 const user=fixture.users[1];const identity={p_user_id:user.id,p_tenant_id:user.tenantId};
 const journey=await fixture.admin.from("user_journey").upsert({user_id:user.id,tenant_id:user.tenantId,current_level:5,phase:"simulation",completed_levels:[0,1,2,3,4]},{onConflict:"tenant_id,user_id"}).select("version").single();expect(journey.error).toBeNull();
 const started=await arenaRpc(fixture, "start_simulation_attempt",{...identity,p_request_id:randomUUID(),p_expected_journey_version:journey.data!.version,p_phase:"simulation"});
 const sessionId=started.attempt.id;const before=await session(sessionId);
 const patch={...identity,p_session_id:sessionId,p_request_id:randomUUID(),p_expected_crm_version:0,p_patch:{authority:"Diretor financeiro"}};
 const first=await arenaRpc(fixture, "patch_simulation_crm",patch);expect(first.attempt.crmVersion).toBe(1);
 expect(await arenaRpc(fixture, "patch_simulation_crm",patch)).toEqual(first);
 await arenaRpc(fixture, "patch_simulation_crm",{...patch,p_request_id:randomUUID(),p_expected_crm_version:1});
 expect(await events(user.id)).toHaveLength(1);
 const stale=await arenaRpc(fixture, "patch_simulation_crm",{...patch,p_request_id:randomUUID(),p_patch:{authority:"Outro"}});expect(stale.code).toBe("state-conflict");expect(await events(user.id)).toHaveLength(1);
 await arenaRpc(fixture, "patch_simulation_crm",{...patch,p_request_id:randomUUID(),p_expected_crm_version:2,p_patch:{authority:"",scheduledAt:"2026-10-01T10:00"}});
 const recorded=await events(user.id);expect(recorded.map(r=>r.xapi_statement.verb.id).sort()).toEqual(["cleared-crm-field","filled-crm-field","scheduled-closer-meeting"]);
 expect(JSON.stringify(recorded)).not.toContain("Diretor financeiro");expect(JSON.stringify(recorded)).not.toContain("2026-10-01T10:00");
 const after=await session(sessionId);expect(after).toMatchObject({patience_current:before.patience_current,attempt_seed:before.attempt_seed,persona_context:before.persona_context,state_version:before.state_version});
 expect((await user.client.rpc("patch_simulation_crm",patch)).error).not.toBeNull();
});
async function events(userId:string){const result=await fixture.admin.from("telemetry_xapi").select("xapi_statement").eq("user_id",userId);expect(result.error).toBeNull();return result.data!;}
async function session(id:string){const result=await fixture.admin.from("simulation_sessions").select("patience_current,attempt_seed,persona_context,state_version").eq("id",id).single();expect(result.error).toBeNull();return result.data!;}
