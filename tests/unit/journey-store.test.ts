import { afterEach, expect, it, vi } from "vitest";
import { buildSdrActor } from "./support/actors";
import { buildJourney } from "./support/simulation";
const rpc=vi.fn();
vi.mock("server-only",()=>({}));
vi.mock("@/lib/supabase/admin-client",()=>({createAdminSupabaseClient:()=>({rpc})}));
import { completeLevelZeroV2, readJourneyV2, transitionJourney } from "@/lib/supabase/journey-store";
const actor={...buildSdrActor(),demoMode:false};
afterEach(()=>vi.clearAllMocks());
it("maps N0 id to an idempotency request and returns persisted evidence projection",async()=>{
  const journey=buildJourney({version:4,warmupCompletedLevels:[1]},actor.user.id);
  rpc.mockResolvedValue({data:{journey,alreadyCompleted:false},error:null});
  expect(await completeLevelZeroV2(actor,{sessionId:"request-id",expectedJourneyVersion:3,telemetry:[]})).toEqual({ok:true,journey,alreadyCompleted:false});
  expect(rpc).toHaveBeenCalledWith("complete_level_zero_v2",{p_tenant_id:actor.tenant.id,p_user_id:actor.user.id,p_request_id:"request-id",p_expected_version:3,p_telemetry:[]});
});
it("returns the persisted journey on CAS conflict",async()=>{
  const journey=buildJourney({version:8},actor.user.id);
  rpc.mockResolvedValue({data:{journey,code:"state-conflict",alreadyCompleted:false},error:null});
  expect(await transitionJourney(actor,{levelId:1,phase:"warmup",expectedJourneyVersion:2,adminOverride:false})).toEqual({ok:false,code:"state-conflict",journey});
});
it("fails closed for invalid actor and malformed SQL response",async()=>{
  await expect(readJourneyV2({...actor,supabaseUserId:"another-user"})).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({data:{currentLevel:1},error:null});
  await expect(readJourneyV2(actor)).rejects.toThrow();
  rpc.mockResolvedValue({data:null,error:{message:"private details"}});
  await expect(readJourneyV2(actor)).rejects.toThrow("Jornada indisponível.");
});
