import { afterEach, expect, it, vi } from "vitest";
import { createSimulationMessageRequest } from "./support/requests";
import { buildSdrActor } from "./support/actors";
import { buildJourney } from "./support/simulation";
const preparation=vi.hoisted(()=>({read:vi.fn(),reserve:vi.fn(),provider:vi.fn()}));
vi.mock("@/lib/supabase/journey-store",()=>({readJourneyV2:preparation.read}));
vi.mock("@/lib/supabase/simulation-store",async importOriginal=>({...await importOriginal<typeof import("@/lib/supabase/simulation-store")>(),reserveSimulationTurn:preparation.reserve}));
vi.mock("@/lib/ai/simulator",()=>({simulateLeadResponse:preparation.provider}));
const requireRouteActor=vi.fn();
vi.mock("@/lib/auth/route-guard",()=>({requireRouteActor,authRouteErrorResponse:()=>null}));
afterEach(()=>vi.clearAllMocks());
it.each([{currentLevel:0,phase:"simulation"},{currentLevel:1,phase:"briefing"},{currentLevel:1,phase:"warmup"}])("returns 409 for persisted preparation state %j without admission",async state=>{
 requireRouteActor.mockResolvedValue(buildSdrActor());preparation.read.mockResolvedValue(buildJourney(state as Parameters<typeof buildJourney>[0]));
 const {POST}=await import("@/app/api/simulations/message/route");
 const response=await POST(createSimulationMessageRequest({sessionId:crypto.randomUUID(),requestId:crypto.randomUUID(),expectedStateVersion:0,message:"Como funciona?"}));
 expect(response.status).toBe(409);expect(preparation.reserve).not.toHaveBeenCalled();expect(preparation.provider).not.toHaveBeenCalled();
});
it.each([{levelId:2},{phase:"boss"},{currentPatience:100},{journey:{currentLevel:5}},{crmState:{budget:"approved"}}])("rejects client-owned progression fields %j before admission",async(extra)=>{
 const {POST}=await import("@/app/api/simulations/message/route");
 const response=await POST(createSimulationMessageRequest({sessionId:crypto.randomUUID(),requestId:crypto.randomUUID(),expectedStateVersion:0,message:"Como funciona?",...extra}));
 expect(response.status).toBe(400);expect(requireRouteActor).not.toHaveBeenCalled();
});
it("rejects an oversized message in an otherwise valid v2 request",async()=>{
 const {POST}=await import("@/app/api/simulations/message/route");
 const response=await POST(createSimulationMessageRequest({sessionId:crypto.randomUUID(),requestId:crypto.randomUUID(),expectedStateVersion:0,message:"a".repeat(4001)}));
 expect(response.status).toBe(400);expect(requireRouteActor).not.toHaveBeenCalled();
});
