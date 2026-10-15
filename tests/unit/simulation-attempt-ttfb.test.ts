import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateSimulationAttempt } from "@/lib/ai/simulation-attempt";
import { getLiveAiModels } from "@/lib/ai/model";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import { demoTenantConfig } from "@/constants/demo";
import { buildSdrActor } from "./support/actors";
import { buildJourney, buildSimulationEvaluation } from "./support/simulation";
const { rpc, streamText }=vi.hoisted(()=>({rpc:vi.fn(),streamText:vi.fn()}));
vi.mock("@/lib/supabase/admin-client",()=>({createAdminSupabaseClient:()=>({rpc})}));
vi.mock("ai",async(original)=>({...await original<typeof import("ai")>(),streamText}));
const actor=buildSdrActor();
beforeEach(()=>{rpc.mockResolvedValue({data:{admitted:true},error:null});vi.stubEnv("GROQ_API_KEY","synthetic");});
afterEach(()=>{vi.restoreAllMocks();vi.clearAllMocks();vi.unstubAllEnvs();});
it.each(["iterator","callback"])("preserves first text TTFB when %s fails after text and settles known usage",async(failure)=>{
 const clock=vi.spyOn(Date,"now").mockReturnValue(100);
 const error=new Error("interrupted stream");
 async function* partials(){clock.mockReturnValue(137);yield {leadReplyText:"Primeira resposta"};if(failure==="iterator")throw error;}
 streamText.mockReturnValue({partialOutputStream:partials(),output:Promise.resolve({leadReplyText:buildSimulationEvaluation().leadReplyText,feedback:buildSimulationEvaluation().feedback}),totalUsage:Promise.resolve({inputTokens:11,outputTokens:7})});
 const journey=buildJourney({currentLevel:1,phase:"simulation"});
 const sessionId=crypto.randomUUID();const candidate=getLiveAiModels()[0];const attemptId=crypto.randomUUID();
 const personaContext=buildSimulationPersonaContext({tenantId:actor.tenant.id,userId:actor.user.id,sessionId,levelId:1,phase:"simulation",journey});
 await expect(generateSimulationAttempt(candidate,{input:{tenant:actor.tenant,user:actor.user,tenantConfig:demoTenantConfig,journey,sessionId,levelId:1,phase:"simulation",message:"Qual impacto?"},deterministic:buildSimulationEvaluation(),personaContext,
  options:{actor,preadmitted:{attemptId,turnId:crypto.randomUUID(),model:candidate.name},onPartial:()=>{if(failure==="callback")throw error;}}})).rejects.toBe(error);
 expect(rpc.mock.calls).toEqual([["settle_ai_attempt",expect.objectContaining({p_attempt_id:attemptId,p_prompt_tokens:11,p_completion_tokens:7,p_ttfb_ms:37})]]);
});
