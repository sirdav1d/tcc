import { buildCrmState, buildJourney, buildSimulationEvaluation } from "./simulation";
import type { AttemptView, TurnResult } from "@/types/simulation";
export function buildAttempt(overrides: Partial<AttemptView> = {}): AttemptView {
 return { id:"11111111-1111-4111-8111-111111111111",levelId:4,phase:"simulation",status:"active",stateVersion:0,crmVersion:0,crm:buildCrmState(),messages:[],serverNow:"2026-09-07T20:00:00Z",activeElapsedMs:0,clockPaused:false,bossTimeLimitMs:480_000,terminationReason:null,lead:null,observedCriteria:[],checklist:[],...overrides };
}
export function buildTurnResult(requestId: string, attempt=buildAttempt()): TurnResult {
 return {requestId,attempt,journey:buildJourney({currentLevel:attempt.levelId,phase:attempt.phase,version:attempt.stateVersion}),evaluation:buildSimulationEvaluation()};
}
