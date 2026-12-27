import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useSimulationSession } from "@/hooks/use-simulation-session";
import { buildAttempt, buildTurnResult } from "./support/attempt";
import { buildJourney } from "./support/simulation";
const journey=buildJourney({currentLevel:5,phase:"simulation"});
it("does not fabricate feedback when reopening a terminal attempt", () => {
 const { result } = renderHook(() => useSimulationSession(journey, buildAttempt({ status: "completed" })));
 expect(result.current.feedback).toBe("");
});
it.each([2, 3, 4] as const)("starts a reopened level %i attempt without training feedback, which its screens never show", (levelId) => {
 const { result } = renderHook(() => useSimulationSession(journey, buildAttempt({ levelId })));
 expect(result.current.feedback).toBe("");
});
it.each([1, 4] as const)("drops the feedback of an earlier question when a level %i attempt ends without a turn", (levelId) => {
 const { result } = renderHook(() => useSimulationSession(journey, buildAttempt({ levelId })));
 const request = result.current.prepareRequest("Qual é o prazo?");
 act(() => { result.current.applyResult(buildTurnResult(request.requestId, buildAttempt({ levelId, stateVersion: 1 }))); });
 expect(result.current.feedback).not.toBe("");
 act(() => { result.current.hydrate(buildAttempt({ levelId, stateVersion: 2, status: "game_over", terminationReason: "time_expired" })); });
 expect(result.current.feedback).toBe("");
});
it("hydrates exact persisted conversation and keeps request identity until confirmation",()=>{
 const attempt=buildAttempt({messages:[{id:"1",role:"assistant",content:"Pergunta anterior"}]});const {result}=renderHook(()=>useSimulationSession(journey,attempt));expect(result.current.messages).toEqual(attempt.messages);
 act(()=>result.current.setInput("Resposta"));let first!:ReturnType<typeof result.current.prepareRequest>;act(()=>{first=result.current.prepareRequest();result.current.showPending(first);});expect(result.current.input).toBe("");
 act(()=>result.current.restoreInput());expect(result.current.prepareRequest()).toEqual(first);
 act(()=>result.current.applyResult(buildTurnResult(first.requestId,buildAttempt({stateVersion:1,messages:[{id:"saved",role:"assistant",content:"Salvo"}]}))));
 expect(result.current.attempt.id).toBe(attempt.id);expect(result.current.messages).toHaveLength(1);expect(result.current.input).toBe("");
 act(()=>result.current.setInput("Próxima"));expect(result.current.prepareRequest()).toMatchObject({sessionId:attempt.id,expectedStateVersion:1});expect(result.current.prepareRequest().requestId).not.toBe(first.requestId);
});
it("does not apply an unrelated request final",()=>{const {result}=renderHook(()=>useSimulationSession(journey,buildAttempt()));expect(()=>result.current.applyResult(buildTurnResult(crypto.randomUUID()))).toThrow();expect(result.current.attempt.stateVersion).toBe(0);});
it("rejects a stale synchronization for an older session even with a higher version",()=>{
 const {result}=renderHook(()=>useSimulationSession(journey,buildAttempt()));const newer=buildAttempt({id:"33333333-3333-4333-8333-333333333333"});
 act(()=>result.current.restart(newer));act(()=>result.current.setInput("Rascunho novo"));
 act(()=>result.current.hydrate(buildAttempt({stateVersion:99,messages:[{id:"old",role:"user",content:"Antiga"}]})));
 expect(result.current.attempt.id).toBe(newer.id);expect(result.current.messages).toEqual(newer.messages);expect(result.current.input).toBe("Rascunho novo");
});
it("keeps the ideas of the last answer until the next attempt", () => {
 const { result } = renderHook(() => useSimulationSession(journey, buildAttempt({ levelId: 2 })));
 expect(result.current.ideas).toBeNull();
 const answer = (ideas?: string[]) => {
  const request = result.current.prepareRequest(`Pergunta ${ideas?.length ?? 0}`);
  const turn = buildTurnResult(request.requestId, buildAttempt({ levelId: 2, stateVersion: result.current.attempt.stateVersion + 1 }));
  if (ideas) turn.evaluation.levelTwo = { vagueFactId: null, ideas };
  act(() => { result.current.applyResult(turn); });
 };
 answer(["E ontem, como foi?"]);
 expect(result.current.ideas).toEqual(["E ontem, como foi?"]);
 answer();
 expect(result.current.ideas).toBeNull();
});
it("retains failure codes and the vague fact from the last accepted turn", () => {
 const { result } = renderHook(() => useSimulationSession(journey, buildAttempt({ levelId: 1 })));
 act(() => result.current.setInput("Qual é o orçamento?"));
 const request = result.current.prepareRequest();
 const turn = buildTurnResult(request.requestId, buildAttempt({ levelId: 1, stateVersion: 1 }));
 turn.evaluation.failureCodes = ["missing:n1.redflags-checked"];
 turn.evaluation.levelOne = { vagueFactId: "red-flag:0", decisionNotice: "incomplete", earlyDecision: "disqualify" };
 act(() => result.current.applyResult(turn));
 expect(result.current.failureCodes).toEqual(["missing:n1.redflags-checked"]);
 expect(result.current.vagueFactId).toBe("red-flag:0");
 expect(result.current.decisionNotice).toBe("disqualify");
 act(() => result.current.restart(buildAttempt({ levelId: 1, stateVersion: 2 })));
 expect(result.current.decisionNotice).toBeNull();
});
it("keeps a diagnosis turn out of the conversation and the chat field", () => {
 const { result } = renderHook(() => useSimulationSession(journey, buildAttempt({ levelId: 2 })));
 act(() => result.current.setInput("Pergunta em andamento"));
 let request!: ReturnType<typeof result.current.prepareRequest>;
 act(() => { request = result.current.prepareRequest("Diagnóstico escrito", "diagnosis"); result.current.showPending(request); });
 expect(request).toMatchObject({ kind: "diagnosis", message: "Diagnóstico escrito" });
 expect(result.current.messages).toEqual(buildAttempt().messages);
 expect(result.current.input).toBe("Pergunta em andamento");
 act(() => result.current.restoreInput());
 expect(result.current.input).toBe("Pergunta em andamento");
});
