import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareSimulationTurn, runSimulationTurn, type SimulationTurnDependencies } from "@/actions/simulation-turn";
import { buildSdrActor } from "./support/actors";
import { buildJourney, buildCrmState, buildSimulationEvaluation } from "./support/simulation";
import { demoTenantConfig } from "@/constants/demo";
import type { ReservedSimulationTurn, TurnResult } from "@/types/simulation";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
const actor=buildSdrActor();
const input={sessionId:crypto.randomUUID(),requestId:crypto.randomUUID(),expectedStateVersion:0,message:"Sim, são dez."};
function fixture() {
 const journey=buildJourney({currentLevel:1,phase:"simulation"});
 const persona=buildSimulationPersonaContext({tenantId:actor.tenant.id,userId:actor.user.id,sessionId:input.sessionId,levelId:1,phase:"simulation",journey});
 const reservation:ReservedSimulationTurn={kind:"reserved",turnId:crypto.randomUUID(),attemptId:crypto.randomUUID(),model:"groq/synthetic",ordinal:2,
  attempt:{id:input.sessionId,levelId:1,phase:"simulation",status:"active",stateVersion:0,crmVersion:1,patience:70,crm:buildCrmState(),messages:[{id:"old",role:"assistant",content:"Quantas pessoas trabalham na equipe?"}],serverNow:new Date().toISOString(),activeElapsedMs:5,clockPaused:true},
  journey,crmSnapshot:buildCrmState({company:"Persisted"}),crmVersion:1,
  context:{scenarioSnapshot:{schemaVersion:1,catalogVersion:0,seed:crypto.randomUUID(),levelId:1,phase:"simulation",tenantConfig:{...demoTenantConfig,version:"frozen"},persona,facts:{secret:"hidden"},criteria:[],revealRules:[]},pedagogyState:{ruleVersion:"attempt-v2-unconfigured",revealedFactIds:[],evidence:[],claims:[]}}};
 const result:TurnResult={requestId:input.requestId,attempt:{...reservation.attempt,stateVersion:1},journey:{...journey,version:journey.version+1},evaluation:buildSimulationEvaluation({ttfbMs:27})};
 const deps:SimulationTurnDependencies={readJourneyV2:vi.fn().mockResolvedValue(journey),reserveSimulationTurn:vi.fn().mockResolvedValue(reservation),freezeSimulationPersona:vi.fn().mockResolvedValue(persona),commitSimulationTurn:vi.fn().mockResolvedValue(result),failSimulationTurn:vi.fn().mockResolvedValue(undefined),simulateLeadResponse:vi.fn().mockResolvedValue(result.evaluation),admitSimulationFallback:vi.fn().mockResolvedValue({turnId:reservation.turnId,attemptId:crypto.randomUUID(),model:"groq/fallback"}),cancelUninvokedAiAttempt:vi.fn().mockResolvedValue(undefined),getPrimaryAiModelName:()=>reservation.model,now:()=>100};
 return {reservation,result,deps};
}
afterEach(()=>vi.unstubAllEnvs());
describe("persisted turn orchestration",()=>{
 it.each([{currentLevel:0,phase:"simulation"},{currentLevel:1,phase:"briefing"},{currentLevel:1,phase:"warmup"}])("rejects preparation state before admission %j",async state=>{
  const {deps}=fixture();vi.mocked(deps.readJourneyV2).mockResolvedValue(buildJourney(state as Parameters<typeof buildJourney>[0]));
  await expect(prepareSimulationTurn({actor,input},deps)).rejects.toThrow();
  expect(deps.reserveSimulationTurn).not.toHaveBeenCalled();expect(deps.simulateLeadResponse).not.toHaveBeenCalled();
 });
 it("passes confirmed preceding question and frozen CRM/context to generation and preserves provider TTFB",async()=>{
  vi.stubEnv("AI_LIVE_MODE","true"); const {deps,reservation,result}=fixture();
  const prepared=await prepareSimulationTurn({actor,input},deps);
  expect(await runSimulationTurn(prepared,deps)).toEqual({kind:"committed",result});
  expect(deps.simulateLeadResponse).toHaveBeenCalledWith(expect.objectContaining({confirmedHistory:reservation.attempt.messages,crmState:reservation.crmSnapshot,sourceTurnId:reservation.turnId,tenantConfig:expect.objectContaining({updatedAt:"frozen"})}),expect.objectContaining({preadmitted:{turnId:reservation.turnId,attemptId:reservation.attemptId,model:reservation.model},deterministicEvaluation:expect.objectContaining({levelCompleted:false,patienceDelta:0})}));
  expect(deps.commitSimulationTurn).toHaveBeenCalledWith(actor,expect.objectContaining({evaluation:expect.objectContaining({ttfbMs:27}),expectedJourneyVersion:reservation.journey.version,expectedStateVersion:0}));
  expect(deps.cancelUninvokedAiAttempt).not.toHaveBeenCalled();
 });
 it("replays confirmed result without invoking, reevaluating, or committing",async()=>{
  const {deps,result}=fixture();vi.mocked(deps.reserveSimulationTurn).mockResolvedValue({kind:"replay",result});
  const prepared=await prepareSimulationTurn({actor,input},deps);
  expect(await runSimulationTurn(prepared,deps)).toEqual({kind:"committed",result});
  expect(deps.simulateLeadResponse).not.toHaveBeenCalled();expect(deps.commitSimulationTurn).not.toHaveBeenCalled();
 });
 it("quota denial invokes no provider or other mutation",async()=>{
  const {deps}=fixture();vi.mocked(deps.reserveSimulationTurn).mockRejectedValue(new Error("quota"));
  await expect(prepareSimulationTurn({actor,input},deps)).rejects.toThrow("quota");
  expect(deps.simulateLeadResponse).not.toHaveBeenCalled();expect(deps.freezeSimulationPersona).not.toHaveBeenCalled();
 });
 it("closes failed commit without cancelling an invoked attempt or losing consumption",async()=>{
  vi.stubEnv("AI_LIVE_MODE","true");const {deps,reservation}=fixture();vi.mocked(deps.commitSimulationTurn).mockRejectedValue(new Error("conflict"));
  const prepared=await prepareSimulationTurn({actor,input},deps);
  await expect(runSimulationTurn(prepared,deps)).rejects.toThrow("conflict");
  expect(deps.cancelUninvokedAiAttempt).not.toHaveBeenCalled();expect(deps.failSimulationTurn).toHaveBeenCalledWith(actor,reservation.turnId);
 });
 it("cancels only a provably uninvoked reservation on early abort",async()=>{
  const {deps}=fixture();const prepared=await prepareSimulationTurn({actor,input},deps);const controller=new AbortController();controller.abort();
  await expect(runSimulationTurn(prepared,deps,undefined,controller.signal)).rejects.toThrow();
  expect(deps.simulateLeadResponse).not.toHaveBeenCalled();expect(deps.cancelUninvokedAiAttempt).toHaveBeenCalledOnce();
 });
});

it("persists rubric evidence and emits one assessment per confirmed turn", async () => {
 const {deps,reservation}=fixture();
 vi.mocked(deps.simulateLeadResponse).mockImplementation(async (_input, options) => options!.deterministicEvaluation!);
 const prepared=await prepareSimulationTurn({actor,input:{...input,message:"Quantas pessoas atuam em vendas?"}},deps);
 await runSimulationTurn(prepared,deps);
 const commit=vi.mocked(deps.commitSimulationTurn).mock.calls[0][1];
 expect(commit.evaluation.ruleVersion).toBe("pedagogy-v2");
 expect(commit.pedagogyState.evidence).toEqual(expect.arrayContaining([expect.objectContaining({criterionId:"n1.size-confirmed",sourceTurnId:reservation.turnId,kind:"observed"})]));
 expect(commit.telemetry).toEqual([expect.objectContaining({verb:{id:"evaluated-turn",display:"evaluated-turn"}})]);
 expect(commit.terminalOutcome).toBe("active");
});
it("assessment exposes structured analytics dimensions without hidden scenario", async()=>{
 const {deps}=fixture();vi.mocked(deps.simulateLeadResponse).mockImplementation(async(_input,options)=>options!.deterministicEvaluation!);
 const prepared=await prepareSimulationTurn({actor,input},deps);await runSimulationTurn(prepared,deps);
 const commit=vi.mocked(deps.commitSimulationTurn).mock.calls[0][1];
 expect(commit.telemetry[0]).toMatchObject({result:{success:false,extensions:{sessionId:input.sessionId,turnId:expect.any(String),ruleVersion:"pedagogy-v2",levelId:1,technique:"triagem",applicableCriteria:expect.arrayContaining(["n1.fit-decision"]),failureCodes:expect.any(Array)}}});
 expect(JSON.stringify(commit.telemetry)).not.toContain("exercise-v2");
});
it("N5 persists the same public and revealed fact IDs that authorize its transcript",async()=>{
 const {deps,reservation}=fixture();
 reservation.attempt.levelId=5;reservation.journey.currentLevel=5;reservation.context.scenarioSnapshot.levelId=5;
 reservation.context.scenarioSnapshot.persona=buildSimulationPersonaContext({tenantId:actor.tenant.id,userId:actor.user.id,sessionId:input.sessionId,levelId:5,phase:"simulation",journey:reservation.journey});
 vi.mocked(deps.simulateLeadResponse).mockImplementation(async(_input,options)=>options!.deterministicEvaluation!);
 await runSimulationTurn(await prepareSimulationTurn({actor,input:{...input,message:"olá"}},deps),deps);
 const opening=vi.mocked(deps.commitSimulationTurn).mock.calls[0][1];
 expect(opening.pedagogyState.revealedFactIds).toEqual(["company","contact","market","opening-context"]);
 expect(opening.evaluation.leadReplyText).not.toMatch(/CFO|20 mil|jurídic|impedimentos|\d{4}-\d{2}-\d{2}T/);
 reservation.context.pedagogyState=opening.pedagogyState;reservation.turnId=crypto.randomUUID();
 const message="Qual orçamento está aprovado? Quem aprova a compra e participará da reunião? Há algum impedimento para a contratação? Qual é a janela disponível para a reunião?";
 await runSimulationTurn(await prepareSimulationTurn({actor,input:{...input,requestId:crypto.randomUUID(),message}},deps),deps);
 const revealed=vi.mocked(deps.commitSimulationTurn).mock.calls[1][1];
 expect(revealed.pedagogyState.scenario).toEqual(opening.pedagogyState.scenario);
 for(const factId of ["budget","decision-maker","risk","meeting-window"]){
  expect(revealed.pedagogyState.revealedFactIds).toContain(factId);
  expect(revealed.pedagogyState.evidence).toContainEqual(expect.objectContaining({sourceTurnId:reservation.turnId,kind:"observed",factIds:expect.arrayContaining([factId])}));
 }
});
