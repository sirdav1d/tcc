import { afterEach, expect, it, vi } from "vitest";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildSdrActor } from "./support/actors";
import { buildJourney } from "./support/simulation";

const input={levelId:1,expectedJourneyVersion:3,version:"warmup-v1",answers:{"n1-fit":"investigate","n1-flag":"exclude","n1-decision":"disqualify"}};
afterEach(()=>resetActionTestModules(["@/lib/supabase/journey-store"]));
function setup(overrides={}) {
  const actor=buildSdrActor();mockActionGuard(actor,"failed");
  const journey=buildJourney({currentLevel:1,phase:"warmup",version:3,...overrides});
  const completeWarmup=vi.fn().mockResolvedValue({ok:true,alreadyCompleted:false,journey:{...journey,warmupCompletedLevels:[1],version:4}});
  vi.doMock("@/lib/supabase/journey-store",()=>({readJourneyV2:vi.fn().mockResolvedValue(journey),completeWarmup}));
  vi.doMock("next/cache",()=>({revalidatePath:vi.fn()}));
  return {actor,completeWarmup};
}
it("persists only server-graded evidence using authenticated identity",async()=>{
  const {actor,completeWarmup}=setup();const {submitWarmupAction}=await import("@/actions/game");
  expect(await submitWarmupAction(input)).toMatchObject({ok:true,grade:{complete:true},journey:{version:4,warmupCompletedLevels:[1]}});
  expect(completeWarmup).toHaveBeenCalledWith(actor,expect.objectContaining({levelId:1,expectedJourneyVersion:3,version:"warmup-v1"}));
});
it("allows incorrect answers to retry without persistence",async()=>{
  const {completeWarmup}=setup();const {submitWarmupAction}=await import("@/actions/game");
  expect(await submitWarmupAction({...input,answers:{}})).toMatchObject({ok:true,grade:{complete:false,incorrectIds:["n1-fit","n1-flag","n1-decision"]}});
  expect(completeWarmup).not.toHaveBeenCalled();
});
it.each([{phase:"briefing"},{currentLevel:2},{version:4}])("rejects phase, level or CAS mismatch %j",async overrides=>{
  const {completeWarmup}=setup(overrides);const {submitWarmupAction}=await import("@/actions/game");
  expect((await submitWarmupAction(input)).ok).toBe(false);expect(completeWarmup).not.toHaveBeenCalled();
});
it.each([{version:"forged"},{levelId:0},{tenantId:"forged"},{answers:{...input.answers,forged:"correct"}},{answers:{...input.answers,"n1-fit":"forged"}}])("rejects unknown input before writes %j",async override=>{
  const {completeWarmup}=setup();const {submitWarmupAction}=await import("@/actions/game");
  expect((await submitWarmupAction({...input,...override})).ok).toBe(false);expect(completeWarmup).not.toHaveBeenCalled();
});
it("accepts re-study of completed warmup without changing advanced journey",async()=>{
  const {completeWarmup}=setup({currentLevel:3,phase:"simulation",warmupCompletedLevels:[1]});
  const {submitWarmupAction}=await import("@/actions/game");
  expect(await submitWarmupAction(input)).toMatchObject({ok:true,grade:{complete:true},journey:{currentLevel:3}});
  expect(completeWarmup).not.toHaveBeenCalled();
});
