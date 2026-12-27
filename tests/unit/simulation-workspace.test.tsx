import type { CompanyContextSummary } from "@/types/domain";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVELS } from "@/constants/levels";
import { DIAGNOSIS_DRAWER_DELAY_MS, SIMULATION_UNSENT_REPORT_MESSAGE } from "@/constants/simulation";
import { LEVEL_ONE_DECISION_NOTICES, LEVEL_ONE_DECISION_PROMPTS, LEVEL_TWO_INTRODUCTION_QUESTION, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { questionsLeftText, startsUpper } from "@/helpers/game/level-two-progress";
import { buildAttemptDiagnosis } from "./support/diagnosis-view";
import { buildLevelOneProgress } from "@/helpers/game/level-one-progress";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { HANDOFF_FIELDS } from "@/helpers/game/handoff";
import { buildAttempt, buildLevelFiveAttempt, buildSaleAttempt, buildTurnResult, FULL_CRM, MEETING_SLOTS, TALKING } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { buildAttemptNegotiation } from "./support/attempt-negotiation";
import type { AttemptView, TurnResult } from "@/types/simulation";
import { openSimulationActions, selectSimulationAction } from "./support/simulation-ui";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [] };
const mocks=vi.hoisted(()=>({crm:vi.fn(),start:vi.fn(),restart:vi.fn(),sync:vi.fn(),phase:vi.fn()}));
vi.mock("canvas-confetti",async()=>(await import("./support/level-zero-ui")).createConfettiMock());
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}));
vi.mock("@/actions/crm",()=>({recordCrmFieldAction:mocks.crm}));
vi.mock("@/actions/simulation",()=>({startSimulationAttemptAction:mocks.start,restartSimulationAttemptAction:mocks.restart,syncSimulationClockAction:mocks.sync}));
vi.mock("@/actions/game",()=>({setPhaseAction:mocks.phase}));
const journey=buildJourney({currentLevel:5,phase:"simulation"});
const attempt=buildAttempt();
it("lets administrators choose another level and any phase with server-validated override", async () => {
 mocks.phase.mockImplementation(async (input) => ({ ok: true, journey: { ...journey, currentLevel: input.levelId, phase: input.phase, version: input.expectedJourneyVersion + 1 } }));
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, currentLevel: 1, phase: "briefing", version: 7 }} canTestAllLevels />);
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Qualificação" }));
 fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
 await screen.findByRole("region", { name: "Briefing do nível" });
 fireEvent.mouseDown(screen.getByRole("tab", { name: "Desafio" }), { button: 0, ctrlKey: false });
 await waitFor(() => expect(screen.getByRole("button", { name: "Iniciar desafio" })).toHaveProperty("disabled", false));
 expect(mocks.phase.mock.calls.map(([input]) => input)).toEqual([
  { action: "set-phase", levelId: 5, phase: "briefing", expectedJourneyVersion: 7, adminOverride: true },
  { action: "set-phase", levelId: 5, phase: "boss", expectedJourneyVersion: 8, adminOverride: true },
 ]);
});
it("flushes the active admin CRM before switching levels", async () => {
 let confirm!: (value: unknown) => void;
 mocks.crm.mockImplementationOnce(() => new Promise(resolve => { confirm = resolve; }));
 mocks.phase.mockResolvedValue({ ok: true, journey: { ...journey, currentLevel: 4, phase: "briefing", version: 8 } });
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 7 }} initialAttempt={attempt} canTestAllLevels />);
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
 fireEvent.change(screen.getByLabelText("Problema"), { target: { value: "Anotação antes da troca" } });
 fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
 await waitFor(() => expect(mocks.crm).toHaveBeenCalledTimes(1));
 expect(mocks.phase).not.toHaveBeenCalled();
 await act(async () => confirm({ ok: true, attempt: buildAttempt({ crmVersion: 1, crm: { ...attempt.crm, pain: "Anotação antes da troca" } }) }));
 await waitFor(() => expect(mocks.phase).toHaveBeenCalledWith(expect.objectContaining({ levelId: 4, adminOverride: true })));
 expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
 expect(screen.getByRole("heading", { name: "Nível 4 · A Oportunidade" })).toBeTruthy();
});
it("does not change a level when admin CRM confirmation fails", async () => {
 mocks.crm.mockRejectedValueOnce(new Error("offline"));
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={attempt} canTestAllLevels />);
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
 fireEvent.change(screen.getByLabelText("Problema"), { target: { value: "Rascunho preservado" } });
 fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
 await screen.findAllByRole("alert");
 expect(mocks.phase).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
 expect(screen.getByLabelText("Problema")).toHaveProperty("value", "Rascunho preservado");
});
it.each([false, true])("adopts refreshed journey before a start (previous rejection: %s)", async (rejectFirst) => {
 const initial = { ...journey, version: 7 };
 if (rejectFirst) mocks.start.mockResolvedValueOnce({ ok: false });
 mocks.start.mockResolvedValue({ ok: true, attempt });
 const { rerender } = render(<SimulationWorkspace companyContext={companyContext} initialJourney={initial} />);
 if (rejectFirst) { fireEvent.click(screen.getByRole("button", { name: "Iniciar simulação" })); await screen.findByRole("alert"); }
 rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...initial, version: 8 }} />);
 fireEvent.click(screen.getByRole("button", { name: "Iniciar simulação" }));
 await screen.findByLabelText("Mensagem ao lead");
 expect(mocks.start.mock.calls.at(-1)![0].expectedJourneyVersion).toBe(8);
});
it("hydrates a refreshed active attempt without losing local CRM or message drafts", async () => {
 const { rerender } = render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 7 }} initialAttempt={attempt} />);
 fireEvent.change(screen.getByLabelText("Problema"), { target: { value: "Rascunho local" } });
 fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Pergunta ainda não enviada" } });
 const next = buildAttempt({ stateVersion: 2, crmVersion: 1, crm: { ...attempt.crm, authority: "Diretora" }, messages: [...TALKING, { id: "remote", role: "assistant", content: "Mensagem confirmada em outra aba" }] });
 rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 8 }} initialAttempt={next} />);
 expect(await screen.findByText("Mensagem confirmada em outra aba")).toBeTruthy();
 expect(screen.getByLabelText("Problema")).toHaveProperty("value", "Rascunho local");
 expect(screen.getByLabelText("Quem decide")).toHaveProperty("value", "Diretora");
 expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", "Pergunta ainda não enviada");
 expect(mocks.crm).not.toHaveBeenCalled();
});
it.each([true, false])("archives local CRM before adopting another attempt or its absence (%s)", async (hasAttempt) => {
 const { rerender } = render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 7 }} initialAttempt={attempt} />);
 fireEvent.change(screen.getByLabelText("Problema"), { target: { value: "Anotação da tentativa anterior" } });
 fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Mensagem ainda em revisão" } });
 const next = hasAttempt ? buildAttempt({ id: "33333333-3333-4333-8333-333333333333", messages: [...TALKING, { id: "new", role: "assistant", content: "Nova tentativa remota" }] }) : null;
 rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 8 }} initialAttempt={next} />);
 expect(await screen.findByText("Anotação da tentativa anterior")).toBeTruthy();
 if (hasAttempt) {
  expect(screen.getByText("Nova tentativa remota")).toBeTruthy();
  expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", "");
 }
 else expect(screen.getByRole("button", { name: "Iniciar simulação" })).toBeTruthy();
 expect(mocks.crm).not.toHaveBeenCalled();
});
function renderWorkspace(){return render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={attempt}/>);}
function send(text:string){fireEvent.change(screen.getByLabelText("Mensagem ao lead"),{target:{value:text}});fireEvent.click(screen.getByRole("button",{name:"Enviar mensagem"}));}
function response(request:Record<string,unknown>,version=1){const result=buildTurnResult(String(request.requestId),buildAttempt({stateVersion:version,messages:[{id:"u",role:"user",content:String(request.message)},{id:"a",role:"assistant",content:"Confirmado"}]}));return new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`);}
beforeEach(()=>{Object.defineProperty(HTMLElement.prototype,"scrollIntoView",{configurable:true,value:vi.fn()});mocks.crm.mockImplementation(async(input)=>({ok:true,attempt:buildAttempt({crmVersion:input.expectedCrmVersion+1,crm:{...attempt.crm,...input.patch}})}));mocks.sync.mockResolvedValue({ok:true,attempt,journey});});
afterEach(()=>{Reflect.deleteProperty(HTMLElement.prototype,"scrollIntoView");vi.useRealTimers();vi.clearAllMocks();vi.unstubAllGlobals();vi.restoreAllMocks();});
it("preserves persisted session across final and sends only v2 authority-free requests",async()=>{
 const fetch=vi.fn().mockImplementation(async(_url,init)=>response(JSON.parse(init.body)));vi.stubGlobal("fetch",fetch);renderWorkspace();
 send("primeira");await waitFor(()=>expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value",""));
 send("segunda");await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));
 const [first,second]=fetch.mock.calls.map(([,init])=>JSON.parse(init.body));
 expect(first.sessionId).toBe(attempt.id);expect(second.sessionId).toBe(attempt.id);expect(second.expectedStateVersion).toBe(1);expect(second.requestId).not.toBe(first.requestId);
 expect(Object.keys(first).sort()).toEqual(["expectedStateVersion","kind","message","requestId","sessionId"]);
});
it("saves blur before chat and while generation is pending without discarding edits",async()=>{
 let complete!:(response:Response)=>void;const fetch=vi.fn().mockImplementation(()=>new Promise<Response>(resolve=>{complete=resolve;}));vi.stubGlobal("fetch",fetch);renderWorkspace();
 const field=screen.getByRole("textbox",{name:"Quem decide"});fireEvent.change(field,{target:{value:"Diretor"}});fireEvent.blur(field);
 await waitFor(()=>expect(mocks.crm).toHaveBeenCalledTimes(1));send("pergunta");await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
 fireEvent.change(field,{target:{value:"Conselho"}});fireEvent.blur(field);await waitFor(()=>expect(mocks.crm).toHaveBeenCalledTimes(2));
 await act(async()=>complete(response(JSON.parse(fetch.mock.calls[0][1].body))));
 expect(field).toHaveProperty("value","Conselho");
});
it("keeps draft and retries the identical request after losing response",async()=>{
 const fetch=vi.fn().mockRejectedValueOnce(new Error("network")).mockImplementationOnce(async(_url,init)=>response(JSON.parse(init.body)));vi.stubGlobal("fetch",fetch);renderWorkspace();
 send("pergunta");await screen.findByRole("alert");expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value","pergunta");
 fireEvent.click(screen.getByRole("button",{name:"Enviar mensagem"}));await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
});
it("waits for CRM confirmation before invoking the chat transport",async()=>{
 let confirm!:(value:unknown)=>void;mocks.crm.mockImplementationOnce(()=>new Promise(resolve=>{confirm=resolve;}));const fetch=vi.fn().mockImplementation(async(_url,init)=>response(JSON.parse(init.body)));vi.stubGlobal("fetch",fetch);renderWorkspace();
 const field=screen.getByRole("textbox",{name:"Problema"});fireEvent.change(field,{target:{value:"Retrabalho"}});fireEvent.blur(field);send("pergunta");
 expect(fetch).not.toHaveBeenCalled();await act(async()=>confirm({ok:true,attempt:buildAttempt({crmVersion:1,crm:{...attempt.crm,pain:"Retrabalho"}})}));await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
});
it("shows only allowed preparation transitions and sends expected journey version",async()=>{
 const briefing={...journey,phase:"briefing" as const,version:7};mocks.phase.mockResolvedValue({ok:true,journey:{...briefing,phase:"warmup",version:8}});
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={briefing}/>);
 expect(screen.queryByRole("button",{name:"Ir para Boss fight"})).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"Avançar"}));await waitFor(()=>expect(mocks.phase).toHaveBeenCalledWith({action:"set-phase",levelId:5,phase:"warmup",expectedJourneyVersion:7}));
 expect(screen.getByRole("tab",{name:/Simulação/})).toHaveProperty("disabled",true);expect(screen.queryByRole("button",{name:"Iniciar simulação"})).toBeNull();
});
it("refreshes allowed controls from the server journey after a transition conflict",async()=>{
 mocks.phase.mockResolvedValue({ok:false,code:"state-conflict",journey:{...journey,phase:"warmup",version:9},error:"conflict"});
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={{...journey,phase:"briefing"}}/>);fireEvent.click(screen.getByRole("button",{name:"Avançar"}));
 await waitFor(()=>expect(screen.queryByRole("button",{name:"Avançar"})).toBeNull());expect(await screen.findByRole("alert")).toBeTruthy();
});
it.each(["restart","transition"])("preserves terminal CRM draft and allows %s without PATCH on the closed attempt",async(departure)=>{
 let finish!:(value:Response)=>void;const fetch=vi.fn().mockImplementation(()=>new Promise<Response>(resolve=>{finish=resolve;}));vi.stubGlobal("fetch",fetch);
 const next=buildAttempt({id:"33333333-3333-4333-8333-333333333333"});mocks.restart.mockResolvedValue({ok:true,attempt:next});
 mocks.phase.mockResolvedValue({ok:true,journey:{...journey,phase:"boss",version:2}});
 mocks.crm.mockResolvedValue({ok:false,code:"state-conflict",attempt:buildAttempt({status:"completed",stateVersion:1})});renderWorkspace();
 send("Qual prioridade?");await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));fireEvent.change(screen.getByLabelText("Problema"),{target:{value:"Rascunho durante resposta"}});
 const result=buildTurnResult(JSON.parse(fetch.mock.calls[0][1].body).requestId,buildAttempt({status:"completed",stateVersion:1}));result.journey={...journey,version:1,bossFightsUnlocked:{...journey.bossFightsUnlocked,5:true},recoveryWinsNeeded:0};
 await act(async()=>finish(new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`)));
 fireEvent.click(await screen.findByRole("button",{name:"Avançar para o resultado"}));
 fireEvent.click(screen.getByRole("button",{name:departure==="restart"?"Repetir simulação":"Ir para o desafio"}));
 await waitFor(()=>expect(departure==="restart"?mocks.restart:mocks.phase).toHaveBeenCalledTimes(1));
 expect(mocks.crm).not.toHaveBeenCalled();expect(screen.getByText("Rascunho durante resposta")).toBeTruthy();
});
it("serializes synchronization so restart cannot overtake its response",async()=>{
 let finish!:(value:unknown)=>void;mocks.sync.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));renderWorkspace();
 await selectSimulationAction("Atualizar conversa");
 await openSimulationActions();
 const restart=screen.getByRole("menuitem",{name:"Reiniciar conversa"});
 expect(restart.getAttribute("aria-disabled")).toBe("true");
 fireEvent.click(restart);expect(mocks.restart).not.toHaveBeenCalled();await act(async()=>finish({ok:true,attempt,journey}));
});
it("renders the monotonic N5 boss projection and requests authoritative expiration",async()=>{
 vi.useFakeTimers();let now=0;vi.spyOn(performance,"now").mockImplementation(()=>now);
 const bossJourney=buildJourney({currentLevel:5,phase:"boss"});
 const bossAttempt=buildAttempt({levelId:5,phase:"boss",activeElapsedMs:479_999,clockPaused:false});
 const expiredAttempt=buildAttempt({...bossAttempt,status:"game_over",terminationReason:"time_expired",stateVersion:1,clockPaused:true});
 const recoveryJourney=buildJourney({currentLevel:5,phase:"simulation",version:1,recoveryWinsNeeded:2,consecutiveSimulationWins:0,
   bossFightsUnlocked:{...bossJourney.bossFightsUnlocked,5:false}});
 mocks.sync.mockResolvedValue({ok:true,attempt:expiredAttempt,journey:recoveryJourney});
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={bossJourney} initialAttempt={bossAttempt}/>);
 fireEvent.change(screen.getByLabelText("Problema"),{target:{value:"Rascunho sem blur"}});
 expect(screen.getByRole("timer").textContent).toBe("00:01");
 now=1;
 await act(async()=>vi.advanceTimersByTimeAsync(1_000));
 expect(mocks.sync).toHaveBeenCalledTimes(1);
 expect(mocks.sync).toHaveBeenCalledWith({sessionId:bossAttempt.id});
 expect(screen.queryByRole("timer")).toBeNull();
 expect(within(screen.getByRole("alert")).getAllByRole("listitem").map(item=>item.textContent)).toEqual(PEDAGOGY_RUBRICS[5].criteria.map(id=>ANALYTICS_GAP_LABELS[id]));
 expect(screen.getByRole("button",{name:"Voltar à simulação"})).toBeTruthy();
 await act(async()=>fireEvent.click(screen.getByRole("button",{name:"Voltar à simulação"})));
 expect(screen.getByRole("button",{name:"Iniciar simulação"})).toBeTruthy();
 expect(screen.getByText("Rascunho sem blur")).toBeTruthy();
 expect(mocks.crm).not.toHaveBeenCalled();
});
it("pauses the N5 projection while the provider response is pending",async()=>{
 vi.useFakeTimers();let now=0;vi.spyOn(performance,"now").mockImplementation(()=>now);
 const fetch=vi.fn(()=>new Promise<Response>(()=>undefined));vi.stubGlobal("fetch",fetch);
 const bossJourney=buildJourney({currentLevel:5,phase:"boss"});
 const bossAttempt=buildAttempt({levelId:5,phase:"boss",activeElapsedMs:300_000,clockPaused:false});
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={bossJourney} initialAttempt={bossAttempt}/>);
 send("Qual é a urgência?");
 await act(async()=>Promise.resolve());
 expect(fetch).toHaveBeenCalledTimes(1);
 now=60_000;
 await act(async()=>vi.advanceTimersByTime(1_000));
 expect(screen.getByRole("timer").textContent).toBe("03:00");
});

describe("one-click introduction", () => {
  const opening = { id: "o", role: "assistant" as const, content: "Oi, vocês montam PC?" };
  const levelOneJourney = buildJourney({ currentLevel: 1, phase: "simulation" });
  const levelOneAttempt = (messages = [opening] as AttemptView["messages"], stateVersion = 1) => buildAttempt({ levelId: 1, stateVersion, messages, lead: { name: "Renata Lima", role: null, disc: null } });
  const open = (current = levelOneAttempt()) => render(<SimulationWorkspace companyContext={companyContext} seller={{ name: "David Souza", company: "Cernify" }} initialJourney={levelOneJourney} initialAttempt={current} />);
  const introduce = () => screen.queryByRole("button", { name: "Apresentar-se" });
  const stalledReply = () => vi.fn().mockImplementation((_url, init) => Promise.resolve(new Response(new ReadableStream({
    start(streamController) {
      streamController.enqueue(new TextEncoder().encode('event: token\ndata: {"text":"Oi, "}\n\n'));
      init.signal.addEventListener("abort", () => streamController.error(new DOMException("Aborted", "AbortError")));
    },
  }))));
  const reply = (request: { requestId: string; message: string }) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(request.requestId,
    levelOneAttempt([opening, { id: "u", role: "user", content: request.message }, { id: "a", role: "assistant", content: "Pode sim!" }], 2)))}\n\n`);

  const levelTwoJourney = buildJourney({ currentLevel: 2, phase: "simulation" });
  const levelTwoAttempt = (messages = [opening] as AttemptView["messages"], stateVersion = 1) => buildAttempt({ levelId: 2, stateVersion, messages, lead: { name: "Renata Lima", role: null, disc: null } });
  describe("level one decision", () => {
    const answered = [{ id: "segment", label: "Segmento", state: "verified-blocking" as const }];
    const talking = levelOneAttempt([opening, { id: "u", role: "user", content: "Oi!" }, { id: "a", role: "assistant", content: "Pode sim!" }, { id: "u2", role: "user", content: "É para empresa?" }]);
    it("swaps the field for the two decisions and keeps the focus off the buttons", async () => {
      vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(JSON.parse(init.body).requestId,
        { ...talking, stateVersion: 2, checklist: answered }))}\n\n`)));
      open(talking);
      fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Qual é o seu orçamento?" } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
      const group = await screen.findByRole("group", { name: LEVEL_ONE_DECISION_PROMPTS.answered });
      expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
      expect(within(group).getAllByRole("button")).toHaveLength(2);
      expect(document.activeElement).toBe(group);
    });
    it("sends one decision even on a double click, with the message the chat shows", async () => {
      const fetch = vi.fn().mockImplementation(() => new Promise(() => undefined)); vi.stubGlobal("fetch", fetch);
      open({ ...talking, checklist: answered });
      expect(screen.queryByText(questionsLeftText(9))).toBeNull();
      const button = screen.getByRole("button", { name: "Desqualificar lead" });
      fireEvent.click(button); fireEvent.click(button);
      await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
      const body = JSON.parse(fetch.mock.calls[0][1].body);
      expect(body.kind).toBe("disqualify");
      expect(within(screen.getByRole("log", { name: "Conversa com o lead" })).getByText(body.message)).toBeTruthy();
    });
    it.each(["simulation", "boss"] as const)("shows the questions left and hides the verdict during the %s", (phase) => {
      open({ ...talking, phase, checklist: [...answered, { id: "size", label: "Porte mínimo", state: "pending" }] });
      expect(screen.getAllByText(questionsLeftText(9)).length).toBeGreaterThan(0);
      expect(screen.queryByText("Não atende")).toBeNull();
      expect(screen.queryByRole("button", { name: "Desqualificar lead" })).toBeNull();
    });
    it("leaves the last messages on screen before the result, until the player asks for it", async () => {
      vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => {
        const request = JSON.parse(init.body);
        const result = buildTurnResult(request.requestId, { ...talking, phase: "boss", stateVersion: 2, status: "completed", checklist: answered,
          messages: [...talking.messages, { id: "d", role: "user", content: request.message }, { id: "f", role: "assistant", content: "Até mais!" }] });
        result.journey = buildJourney({ currentLevel: 2, phase: "briefing", completedLevels: [0, 1], version: 2 });
        return new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`);
      }));
      render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...levelOneJourney, phase: "boss" }} initialAttempt={{ ...talking, phase: "boss", checklist: answered }} />);
      fireEvent.click(screen.getByRole("button", { name: "Desqualificar lead" }));
      expect(await screen.findByText("Até mais!")).toBeTruthy();
      const showResult = await screen.findByRole("button", { name: "Avançar para o resultado" });
      expect(screen.queryByRole("button", { name: "Ver conversa" })).toBeNull();
      expect(screen.queryByText("Não atende")).toBeNull();
      expect(document.querySelector("canvas[aria-hidden]")).toBeNull();
      fireEvent.click(showResult);
      expect(screen.getByRole("button", { name: "Ver conversa" })).toBeTruthy();
      expect(document.querySelector("canvas[aria-hidden]")).not.toBeNull();
    });
    it("explains that the questions ran out when a criterion was left open", () => {
      const asked = Array.from({ length: 9 }, (_, index) => ({ id: `q${index}`, role: "user" as const, content: "?" }));
      open({ ...talking, messages: [...talking.messages, ...asked], checklist: [...answered, { id: "size", label: "Porte mínimo", state: "pending" }] });
      expect(screen.getByRole("group", { name: LEVEL_ONE_DECISION_PROMPTS.outOfQuestions })).toBeTruthy();
      expect(screen.getByText(LEVEL_ONE_DECISION_PROMPTS.outOfQuestions)).toBeTruthy();
    });
    it("shows only the two buttons when nothing needs explaining, and still names them for a screen reader", () => {
      open({ ...talking, checklist: answered });
      expect(within(screen.getByRole("group", { name: LEVEL_ONE_DECISION_PROMPTS.answered })).getAllByRole("button")).toHaveLength(2);
      expect(screen.queryByText(LEVEL_ONE_DECISION_PROMPTS.answered)).toBeNull();
    });
  });
  it("does not carry an unsent message to the conversation with the next lead", async () => {
    const talking = levelOneAttempt([opening, { id: "u", role: "user", content: "Oi!" }]);
    const { rerender } = open(talking);
    fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Renata, qual é o seu orçamento?" } });
    const next = { ...talking, id: "44444444-4444-4444-8444-444444444444" };
    rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...levelOneJourney, version: levelOneJourney.version + 1 }} initialAttempt={next} />);
    await waitFor(() => expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("value", ""));
  });
  it("shows the company criteria while the lead's first message is on its way, not the generic steps of the level", () => {
    vi.stubGlobal("fetch", stalledReply());
    const icpCriteria = { segments: ["B2B" as const], size: { label: "vendedores", minimum: 5 }, redFlags: ["Revenda"] };
    render(<SimulationWorkspace companyContext={{ ...companyContext, icpCriteria }} initialJourney={levelOneJourney} initialAttempt={levelOneAttempt([], 0)} />);
    const items = within(screen.getByRole("list", { name: "Critérios do ICP" })).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[2].textContent).toMatch(/revenda/i);
    expect(screen.queryByText(LEVELS[1].warmup[0])).toBeNull();
  });
  it("sends one message even on a double click, then focuses the composer", async () => {
    const fetch = vi.fn().mockImplementation(async (_url, init) => reply(JSON.parse(init.body))); vi.stubGlobal("fetch", fetch);
    open();
    expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
    const button = introduce()!; fireEvent.click(button); fireEvent.click(button, { detail: 2 });
    const composer = await screen.findByLabelText("Mensagem ao lead");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body).message).toContain("Aqui é David, da Cernify.");
    expect(document.activeElement).toBe(composer);
    expect(introduce()).toBeNull();
  });
  it("offers the button again with the same request after a failure", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("network")).mockImplementationOnce(async (_url, init) => reply(JSON.parse(init.body))); vi.stubGlobal("fetch", fetch);
    open(); fireEvent.click(introduce()!);
    await screen.findByRole("alert");
    await waitFor(() => expect(introduce()).toHaveProperty("disabled", false));
    fireEvent.click(introduce()!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
  });
  it("does not come back when the page reloads after the introduction", () => {
    open(levelOneAttempt([opening, { id: "u", role: "user", content: "Oi!" }]));
    expect(introduce()).toBeNull();
    expect(screen.getByLabelText("Mensagem ao lead")).not.toBe(document.activeElement);
  });
  it("moves the focus to the composer while the lead replies and keeps what the player types meanwhile", async () => {
    let finish!: (value: Response) => void;
    const fetch = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; })); vi.stubGlobal("fetch", fetch);
    open();
    fireEvent.click(introduce()!);
    const composer = await screen.findByLabelText("Mensagem ao lead");
    expect(document.activeElement).toBe(composer);
    expect(introduce()).toBeNull();
    fireEvent.change(composer, { target: { value: "A compra é para você?" } });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await act(async () => finish(reply(JSON.parse(fetch.mock.calls[0][1].body))));
    expect(await screen.findByText("Pode sim!")).toBeTruthy();
    expect(screen.getByLabelText("Mensagem ao lead")).toBe(composer);
    expect(composer).toHaveProperty("value", "A compra é para você?");
  });
  it("offers the introduction again, with the same request, when the reply stops halfway", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response('event: token\ndata: {"text":"Oi, "}\n\n'))
      .mockImplementationOnce(async (_url, init) => reply(JSON.parse(init.body)));
    vi.stubGlobal("fetch", fetch);
    open();
    fireEvent.click(introduce()!);
    await screen.findByRole("alert");
    await waitFor(() => expect(introduce()).toHaveProperty("disabled", false));
    fireEvent.click(introduce()!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
  });
  it("sends the level two introduction question with the lead's opening", async () => {
    const levelTwoReply = (request: { requestId: string; message: string }) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(request.requestId,
      levelTwoAttempt([opening, { id: "u", role: "user", content: request.message }, { id: "a", role: "assistant", content: "Pode sim!" }], 2)))}\n\n`);
    const fetch = vi.fn().mockImplementation(async (_url, init) => levelTwoReply(JSON.parse(init.body))); vi.stubGlobal("fetch", fetch);
    render(<SimulationWorkspace companyContext={companyContext} seller={{ name: "David Souza", company: "Cernify" }} initialJourney={levelTwoJourney} initialAttempt={levelTwoAttempt()} />);
    fireEvent.click(introduce()!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetch.mock.calls[0][1].body).message).toContain(LEVEL_TWO_INTRODUCTION_QUESTION);
  });
  it.each([["simulation", true], ["boss", false]] as const)("offers an idea in the %s only when the server sent one", (phase, suggests) => {
    vi.stubGlobal("fetch", stalledReply());
    const diagnosis = buildAttemptDiagnosis({ hints: [{ topic: "frequência de uso", question: "Usa todo dia?" }] });
    const talking = { ...levelTwoAttempt([opening, { id: "u", role: "user", content: "Oi!" }, { id: "a", role: "assistant", content: "Pode sim!" }]), phase, diagnosis };
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...levelTwoJourney, phase }} initialAttempt={talking} />);
    expect(Boolean(screen.queryByText("Usa todo dia?"))).toBe(suggests);
  });
  it("writes the diagnosis in a drawer below the conversation, which stays readable", async () => {
    const stages = [{ id: "today" as const, done: true }, { id: "obstacle" as const, done: true }];
    const talk = [opening, { id: "u", role: "user" as const, content: "Oi!" }, { id: "a", role: "assistant" as const, content: "Pode sim!" }];
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(JSON.parse(init.body).requestId,
      { ...levelTwoAttempt([...talk, { id: "r", role: "assistant", content: "O que você me indica?" }], 2), diagnosis: buildAttemptDiagnosis({ stages, moment: "ready" }) }))}\n\n`)));
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={levelTwoJourney} initialAttempt={{ ...levelTwoAttempt(talk), diagnosis: buildAttemptDiagnosis() }} />);
    expect(screen.queryByRole("button", { name: "Escrever diagnóstico" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "O que você espera resolver?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    const field = await screen.findByLabelText("Seu diagnóstico", {}, { timeout: DIAGNOSIS_DRAWER_DELAY_MS + 1_000 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
    expect(within(screen.getByRole("log", { name: "Conversa com o lead" })).getByText("O que você me indica?")).toBeTruthy();
    fireEvent.change(field, { target: { value: "Ela precisa de memória." } });
    fireEvent.click(screen.getByRole("button", { name: "Fechar o diagnóstico" }));
    expect(screen.getByLabelText("Mensagem ao lead")).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", { name: "Escrever diagnóstico" }));
    expect(screen.getByLabelText("Seu diagnóstico")).toHaveProperty("value", "Ela precisa de memória.");
  });
  it("lists the three diagnosis stages before the lead opens", () => {
    vi.stubGlobal("fetch", stalledReply());
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={levelTwoJourney} initialAttempt={levelTwoAttempt([], 0)} />);
    const items = within(screen.getByRole("list", { name: "Etapas do diagnóstico" })).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items.every((item) => item.getAttribute("data-done") === "false")).toBe(true);
  });
});

describe("level completion confetti", () => {
  const confetti = () => document.querySelector("canvas[aria-hidden]");
  const wonJourney = buildJourney({ currentLevel: 4, phase: "briefing", completedLevels: [0, 1, 2, 3], version: 2 });
  // Levels one and two only celebrate when the level ends; the later ones celebrate every win over the last messages.
  const wonLevelTwo = buildJourney({ currentLevel: 3, phase: "briefing", completedLevels: [0, 1, 2], version: 2 });
  async function win(phase: "simulation" | "boss") {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => {
      const result = buildTurnResult(JSON.parse(init.body).requestId, buildAttempt({ levelId: 2, phase, status: "completed", stateVersion: 1 }));
      result.journey = phase === "boss" ? wonLevelTwo : { ...wonLevelTwo, currentLevel: 2, phase, completedLevels: [0, 1] };
      return new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`);
    }));
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={buildJourney({ currentLevel: 2, phase })} initialAttempt={buildAttempt({ levelId: 2, phase })} />);
    send("Podemos seguir?");
    await screen.findByRole("button", { name: "Ver conversa" });
  }
  it("celebrates a finished level once, even after reviewing the conversation", async () => {
    await win("boss");
    const canvas = confetti();
    expect(canvas).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver conversa" }));
    fireEvent.click(screen.getByRole("button", { name: "Avançar para o resultado" }));
    expect(confetti()).toBe(canvas);
  });
  it("does not celebrate a simulation win", async () => {
    await win("simulation");
    expect(confetti()).toBeNull();
  });
  it("does not celebrate again when the page opens on a finished level", () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={wonJourney} initialAttempt={buildAttempt({ levelId: 3, phase: "boss", status: "completed" })} />);
    expect(screen.getByRole("button", { name: "Ver conversa" })).toBeTruthy();
    expect(confetti()).toBeNull();
  });
});
describe("leaving a conversation that already started", () => {
 const messages = [{ id: "a", role: "assistant" as const, content: "Oi!" }, { id: "u", role: "user" as const, content: "Tudo bem?" }];
 const openBriefing = (messageList: AttemptView["messages"]) => {
  mocks.phase.mockReset();
  mocks.phase.mockResolvedValue({ ok: true, journey: { ...journey, phase: "briefing", version: journey.version + 1 } });
  render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={buildAttempt({ messages: messageList })} canTestAllLevels />);
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Briefing" }), { button: 0, ctrlKey: false });
 };
 it("asks before another stage ends it, and keeps it when the player gives up", async () => {
  openBriefing(messages);
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Continuar a conversa" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(mocks.phase).not.toHaveBeenCalled();
 });
 it("changes the stage once the player confirms", async () => {
  openBriefing(messages);
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Encerrar a conversa" }));
  await waitFor(() => expect(mocks.phase).toHaveBeenCalledWith(expect.objectContaining({ phase: "briefing" })));
 });
 it("changes at once while the seller has not said anything", async () => {
  openBriefing([messages[0]]);
  await waitFor(() => expect(mocks.phase).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("alertdialog")).toBeNull();
 });
});

describe("level three attempt in the workspace", () => {
  const notice = "A empresa não oferece isto.";
  const negotiated = (overrides: Partial<AttemptView> = {}) => buildAttempt({ levelId: 3, messages: [{ id: "opening", role: "assistant", content: "Achei caro." }], negotiation: buildAttemptNegotiation({ notice }), ...overrides });

  const objection = { id: "opening", role: "assistant" as const, content: "Achei caro." };
  const levelThree = buildJourney({ currentLevel: 3, phase: "simulation" });
  const hint = buildAttemptNegotiation().hint!;
  const openNegotiation = (current = negotiated({ negotiation: buildAttemptNegotiation() })) => render(<SimulationWorkspace companyContext={companyContext} initialJourney={levelThree} initialAttempt={current} />);
  const sendOffer = () => screen.queryByRole("button", { name: "Enviar proposta" });
  const log = () => screen.getByRole("log", { name: "Conversa com o lead" });

  it("opens with the seller's offer, and the objection and the idea come only after the click", () => {
    vi.stubGlobal("fetch", vi.fn());
    openNegotiation();
    expect(within(log()).queryByText(objection.content)).toBeNull();
    expect(screen.queryByText(hint)).toBeNull();
    expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
    fireEvent.click(sendOffer()!);
    const text = log().textContent!;
    expect(text.indexOf("notebook para edição")).toBeGreaterThan(-1);
    expect(text.indexOf(objection.content)).toBeGreaterThan(text.indexOf("notebook para edição"));
    expect(screen.getByText(hint)).toBeTruthy();
    expect(sendOffer()).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("Mensagem ao lead"));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows the payment and delivery terms of the offer before and after it is sent", () => {
    const offer = { product: "notebook para edição", price: 1500, payment: "em até 3 vezes no cartão", delivery: "em até 15 dias úteis" };
    openNegotiation(negotiated({ negotiation: buildAttemptNegotiation({ offer }) }));
    const described = document.getElementById(sendOffer()!.getAttribute("aria-describedby")!)!.textContent;
    fireEvent.click(sendOffer()!);
    for (const term of [offer.payment, offer.delivery]) {
      expect(described).toContain(term);
      expect(log().textContent).toContain(term);
    }
  });

  it.each<[string, Partial<AttemptView>]>([
    ["after the seller already wrote", { messages: [objection, { id: "u", role: "user", content: "Entendo." }] }],
    ["after the attempt ended", { status: "game_over" }],
  ])("keeps the offer at the top of the conversation %s", (_name, overrides) => {
    openNegotiation(negotiated({ messages: [objection], ...overrides }));
    if (overrides.status) fireEvent.click(screen.getByRole("button", { name: "Ver conversa" }));
    expect(sendOffer()).toBeNull();
    const text = log().textContent!;
    expect(text.indexOf("notebook para edição")).toBeGreaterThan(-1);
    expect(text.indexOf(objection.content)).toBeGreaterThan(text.indexOf("notebook para edição"));
  });

  it("shows the objection right away when the attempt has no offer to send", () => {
    openNegotiation(negotiated({ messages: [objection], negotiation: null }));
    expect(within(log()).getByText(objection.content)).toBeTruthy();
    expect(sendOffer()).toBeNull();
  });

  it.each([["completed", true], ["game_over", false]] as const)("keeps the last messages of a match %s until the player moves on, with the way forward in the place of the field", async (status, celebrates) => {
    const talking = negotiated({ negotiation: buildAttemptNegotiation(), messages: [objection, { id: "u", role: "user", content: "Entendo." }, { id: "a", role: "assistant", content: "Atraso já me custou caro." }] });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => {
      const request = JSON.parse(init.body);
      const messages = [...talking.messages, { id: "d", role: "user" as const, content: request.message }, { id: "f", role: "assistant" as const, content: "Isso resolve." }];
      return new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(request.requestId, { ...talking, stateVersion: 2, status, messages }))}\n\n`);
    }));
    openNegotiation(talking);
    fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "Garanto em 48 horas." } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    expect(await within(log()).findByText("Isso resolve.")).toBeTruthy();
    const forward = await screen.findByRole("button", { name: "Avançar para o resultado" });
    expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
    expect(document.querySelector("canvas[aria-hidden]") !== null).toBe(celebrates);
    fireEvent.click(forward);
    expect(screen.getByRole("button", { name: "Ver conversa" })).toBeTruthy();
  });

  it("shows the notice of an active attempt once in the conversation", () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={buildJourney({ currentLevel: 3, phase: "simulation" })} initialAttempt={negotiated()} />);
    expect(screen.getAllByRole("alert").filter((alert) => alert.textContent === notice)).toHaveLength(1);
  });

  it("drops the notice once the attempt ended", () => {
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={buildJourney({ currentLevel: 3, phase: "simulation" })} initialAttempt={negotiated({ status: "game_over" })} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver conversa" }));
    expect(screen.queryByText(notice)).toBeNull();
  });
});

describe("level four sale in the workspace", () => {
  const seller = { name: "David Souza", company: "Cernify" };
  const levelFour = buildJourney({ currentLevel: 4, phase: "simulation" });
  const open = (current: AttemptView) => render(<SimulationWorkspace companyContext={companyContext} seller={seller} initialJourney={{ ...levelFour, phase: current.phase }} initialAttempt={current} />);
  const button = (name: string) => screen.queryByRole("button", { name });
  const field = () => screen.queryByLabelText("Mensagem ao lead");
  const log = () => screen.getByRole("log", { name: "Conversa com o lead" });
  const currentMoment = () => within(screen.getByRole("list", { name: "Momentos da conversa" })).getAllByRole("listitem").findIndex((item) => item.getAttribute("aria-current") === "step");
  const confetti = () => document.querySelector("canvas[aria-hidden]");
  const typeDraft = (value: string) => fireEvent.change(field()!, { target: { value } });
  const ask = (message: string) => { typeDraft(message); fireEvent.click(button("Enviar mensagem")!); };
  // The server's answer to a turn: the attempt it moves to, with the seller's message and the lead's reply at the end.
  function answerWith(from: AttemptView, next: AttemptView, reply: string, evaluation: Partial<TurnResult["evaluation"]> = {}) {
    return vi.fn().mockImplementation(async (_url, init) => {
      const request = JSON.parse(init.body);
      const messages = [...from.messages, { id: `u${next.stateVersion}`, role: "user" as const, content: request.message }, { id: `a${next.stateVersion}`, role: "assistant" as const, content: reply }];
      const result = buildTurnResult(request.requestId, { ...next, messages });
      return new Response(`event: final\ndata: ${JSON.stringify({ ...result, evaluation: { ...result.evaluation, ...evaluation } })}\n\n`);
    });
  }
  const bodies = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([, init]) => JSON.parse(init.body));

  it("opens the profile moment with the introduction button", async () => {
    const opened = buildSaleAttempt("profile", null, { messages: [{ id: "o", role: "assistant", content: "Meu computador não dá conta." }] });
    const fetch = answerWith(opened, buildSaleAttempt("profile", null, { stateVersion: 2 }), "Claro, pode perguntar."); vi.stubGlobal("fetch", fetch);
    open(opened);
    expect(field()).toBeNull();
    fireEvent.click(button("Apresentar-se")!);
    expect(await within(log()).findByText("Claro, pode perguntar.")).toBeTruthy();
    expect(bodies(fetch)).toEqual([expect.objectContaining({ kind: "message", message: expect.stringContaining("Aqui é David, da Cernify.") })]);
    expect(field()).toHaveProperty("disabled", false);
  });

  it("shows the pending criteria while the lead's first message is on its way", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    open(buildSaleAttempt("profile", null, { messages: [], checklist: [], sale: null, stateVersion: 0 }));
    expect(currentMoment()).toBe(0);
    expect(within(screen.getByRole("list", { name: "Critérios do ICP" })).getAllByRole("listitem")).toHaveLength(1);
  });

  it("swaps the field for the decision, goes on to the problem after it and keeps the unsent draft", async () => {
    const talking = buildSaleAttempt("profile");
    const deciding = buildSaleAttempt("profile", "decide", { stateVersion: 2 });
    let finish!: () => void;
    const reply = answerWith(talking, deciding, "Não, é para mim.");
    vi.stubGlobal("fetch", vi.fn((url, init) => new Promise((resolve) => { finish = () => resolve(reply(url, init)); })));
    open(talking);
    ask("É para revender?");
    typeDraft("Quando você precisa dele?");
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await act(async () => finish());
    expect(await screen.findByRole("group", { name: LEVEL_ONE_DECISION_PROMPTS.answered })).toBeTruthy();
    expect(field()).toBeNull();
    const qualify = answerWith(deciding, buildSaleAttempt("problem", null, { stateVersion: 3 }), "Que bom!"); vi.stubGlobal("fetch", qualify);
    fireEvent.click(button("Qualificar lead")!); fireEvent.click(button("Qualificar lead")!);
    expect(await within(log()).findByText("Que bom!")).toBeTruthy();
    expect(bodies(qualify).map(({ kind }) => kind)).toEqual(["qualify"]);
    expect(within(log()).getByText(bodies(qualify)[0].message)).toBeTruthy();
    expect(currentMoment()).toBe(1);
    expect(field()).toHaveProperty("value", "Quando você precisa dele?");
    expect(document.activeElement).toBe(field());
  });

  it("sends the offer in sight once on a double click, keeps it in the conversation and moves on to the conditions", async () => {
    const ready = buildSaleAttempt("problem", "send-offer");
    const fetch = answerWith(ready, buildSaleAttempt("offer", null, { stateVersion: 2 }), "Passou um pouco do que eu tinha pensado."); vi.stubGlobal("fetch", fetch);
    open(ready);
    expect(field()).toBeNull();
    const send = button("Enviar proposta")!;
    const shown = document.getElementById(send.getAttribute("aria-describedby")!)!.textContent!;
    expect(shown).toContain("computador para trabalho pesado");
    expect(document.activeElement).toBe(send.closest("[role=group]"));
    fireEvent.click(send); fireEvent.click(send);
    expect(await within(log()).findByText("Passou um pouco do que eu tinha pensado.")).toBeTruthy();
    expect(bodies(fetch)).toEqual([expect.objectContaining({ kind: "offer", message: shown })]);
    expect(log().textContent!.split("computador para trabalho pesado")).toHaveLength(2);
    expect(log().textContent!.startsWith(shown)).toBe(false);
    expect(currentMoment()).toBe(2);
    expect(screen.getByRole("list", { name: "Condições da empresa" })).toBeTruthy();
    expect(button("Enviar proposta")).toBeNull();
    expect(field()).toHaveProperty("disabled", false);
  });

  it("offers the offer again, with the same request, after a failure", async () => {
    const ready = buildSaleAttempt("problem", "send-offer");
    const reply = answerWith(ready, buildSaleAttempt("offer", null, { stateVersion: 2 }), "Gostei.");
    const fetch = vi.fn().mockRejectedValueOnce(new Error("network")).mockImplementation(reply); vi.stubGlobal("fetch", fetch);
    open(ready);
    fireEvent.click(button("Enviar proposta")!);
    await screen.findByRole("alert");
    await waitFor(() => expect(button("Enviar proposta")).toHaveProperty("disabled", false));
    fireEvent.click(button("Enviar proposta")!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
  });

  it("does not put the offer at the top of a conversation reopened after it was sent", () => {
    open(buildSaleAttempt("offer"));
    expect(log().textContent).not.toContain("computador para trabalho pesado");
    expect(button("Enviar proposta")).toBeNull();
  });

  it.each(["simulation", "boss"] as const)("never counts the questions and hides the verdicts in the %s, and only the simulation suggests a question", (phase) => {
    const { unmount } = open(buildSaleAttempt("profile", null, { phase }));
    const example = buildLevelOneProgress(buildSaleAttempt("profile").checklist, null).currentStep!.example;
    expect(screen.queryAllByText(example, { exact: false }).length > 0).toBe(phase === "simulation");
    for (let count = 0; count <= 10; count += 1) expect(screen.queryByText(questionsLeftText(count))).toBeNull();
    expect(screen.queryByText("Atende")).toBeNull();
    unmount();
    const later = buildSaleAttempt("problem", null, { phase });
    open({ ...later, checklist: buildSaleAttempt("profile").checklist });
    expect(screen.queryByText(example, { exact: false })).toBeNull();
  });

  it.each([
    ["convincing the lead", "offer", null, "completed", null],
    ["disqualifying the right lead", "profile", "decide", "completed", "Desqualificar lead"],
    ["the wrong button", "profile", "decide", "game_over", "Desqualificar lead"],
  ] as const)("keeps the last messages after %s until the player moves on, with confetti only on a win", async (_name, moment, gate, status, pressed) => {
    const last = buildSaleAttempt(moment, gate);
    vi.stubGlobal("fetch", answerWith(last, { ...last, stateVersion: 2, status, sale: { ...last.sale!, gate: null } }, "Até mais!"));
    open(last);
    if (pressed) fireEvent.click(button(pressed)!);
    else ask("A garantia é de 2 anos.");
    expect(await within(log()).findByText("Até mais!")).toBeTruthy();
    const forward = await screen.findByRole("button", { name: "Avançar para o resultado" });
    expect(field()).toBeNull();
    expect(button("Desqualificar lead")).toBeNull();
    expect(confetti() !== null).toBe(status === "completed");
    fireEvent.click(forward);
    expect(button("Ver conversa")).toBeTruthy();
  });

  it("shows the notice of each moment once: the hasty decision in the profile, the negotiation's own in the offer", async () => {
    const talking = buildSaleAttempt("profile");
    vi.stubGlobal("fetch", answerWith(talking, buildSaleAttempt("profile", null, { stateVersion: 2 }), "Como assim?", { levelOne: { vagueFactId: null, earlyDecision: "disqualify" } }));
    const { unmount } = open(talking);
    ask("Não conseguimos te atender.");
    expect((await screen.findByRole("alert")).textContent).toBe(LEVEL_ONE_DECISION_NOTICES.disqualify);
    unmount();
    const notice = "A empresa não oferece isto.";
    const negotiating = buildSaleAttempt("offer");
    vi.stubGlobal("fetch", answerWith(negotiating, buildSaleAttempt("offer", null, { stateVersion: 2, negotiation: buildAttemptNegotiation({ notice }) }), "Sério?", { failureCodes: ["violated:confrontation"] }));
    open(negotiating);
    ask("Garantia de 5 anos.");
    expect((await screen.findByRole("alert")).textContent).toBe(notice);
  });
});

describe("level five sale in the workspace", () => {
  const seller = { name: "David Souza", company: "Cernify" };
  const criteria: CompanyContextSummary = { ...companyContext, icpCriteria: { segments: ["B2B"], size: { label: "vendedores", minimum: 5 }, redFlags: ["Revenda"] } };
  const levelFive = buildJourney({ currentLevel: 5, phase: "simulation" });
  const open = (current: AttemptView) => render(<SimulationWorkspace companyContext={criteria} seller={seller} initialJourney={{ ...levelFive, phase: current.phase }} initialAttempt={current} />);
  const button = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement | null;
  const field = () => screen.queryByLabelText("Mensagem ao lead");
  const log = () => screen.getByRole("log", { name: "Conversa com o lead" });
  const crmField = (name: "pain" | "budget") => screen.getByLabelText(getCrmFieldLabel(name, 5));
  const showCompany = () => fireEvent.mouseDown(screen.getByRole("tab", { name: "Dicas" }), { button: 0, ctrlKey: false });
  const report = () => screen.getByRole("textbox", { name: "Seu relatório" });
  const writeReport = (text: string) => { fireEvent.click(button("Escrever relatório")!); fireEvent.change(report(), { target: { value: text } }); };
  const answering = (next: AttemptView) => vi.fn().mockImplementation(async (_url, init) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(JSON.parse(init.body).requestId, next))}\n\n`));
  const bodies = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([, init]) => JSON.parse(init.body));
  const said = (attemptView: AttemptView, ...lines: Array<["user" | "assistant", string]>) => [...attemptView.messages, ...lines.map(([role, content], index) => ({ id: `n${index}`, role, content }))];
  beforeEach(() => window.sessionStorage.clear());

  it("waits for the lead's first message and never shows a criterion, a stage or an idea", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    const opening = open(buildLevelFiveAttempt("profile", null, { messages: [], sale: null, stateVersion: 0 }));
    const example = buildLevelOneProgress(buildSaleAttempt("profile").checklist, null).currentStep!.example;
    expect(field()).toHaveProperty("disabled", true);
    expect(screen.queryByText(example, { exact: false })).toBeNull();
    opening.unmount();
    for (const moment of ["profile", "problem", "offer"] as const) {
      const { unmount } = open(buildLevelFiveAttempt(moment));
      for (const name of ["Momentos da conversa", "Critérios do ICP", "Etapas do diagnóstico", "Etapas da negociação"]) expect(screen.queryByRole("list", { name })).toBeNull();
      expect(button("Outra ideia")).toBeNull();
      expect(screen.queryByText(example, { exact: false })).toBeNull();
      unmount();
    }
  });

  it("keeps the CRM and the company in two tabs beside the conversation, and the conditions come with the offer", () => {
    const { unmount } = open(buildLevelFiveAttempt("problem"));
    expect(within(screen.getByRole("tablist", { name: "Informações da venda" })).getAllByRole("tab").map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    expect(crmField("pain")).toBeTruthy();
    showCompany();
    const items = (name: string) => within(screen.getByRole("list", { name })).getAllByRole("listitem").map((item) => item.textContent);
    expect(items("Quem a empresa atende")).toHaveLength(2);
    expect(items("O que impede o atendimento")).toEqual(["Revenda"]);
    expect(screen.queryByRole("list", { name: "Condições da empresa" })).toBeNull();
    expect(field()).toBeTruthy();
    unmount();
    const offered = buildLevelFiveAttempt("offer");
    open(offered);
    showCompany();
    expect(items("Condições da empresa")).toEqual(offered.negotiation!.conditions.map(({ text }) => text));
  });

  it("points every tab on the page to a panel that exists", () => {
    open(buildLevelFiveAttempt("problem"));
    const area = screen.getByRole("tablist", { name: "Área da tentativa" });
    expect(within(area).getAllByRole("tab")).toHaveLength(2);
    for (const tab of within(area).getAllByRole("tab")) expect(document.getElementById(tab.getAttribute("aria-controls")!)).not.toBeNull();
  });

  it("asks for the decision without saying whether every criterion was answered, because only the seller knows", () => {
    open(buildLevelFiveAttempt("profile", "decide"));
    expect(screen.getByRole("group", { name: LEVEL_ONE_DECISION_PROMPTS.unaided })).toBeTruthy();
    expect(screen.queryByText(LEVEL_ONE_DECISION_PROMPTS.unaided)).toBeNull();
  });

  it("leaves the focus with a player who is filling in the CRM when the buttons take the place of the field", async () => {
    let finish!: () => void;
    const reply = answering(buildLevelFiveAttempt("profile", "decide", { stateVersion: 2 }));
    const fetch = vi.fn((url, init) => new Promise((resolve) => { finish = () => resolve(reply(url, init)); })); vi.stubGlobal("fetch", fetch);
    open(buildLevelFiveAttempt("profile"));
    fireEvent.change(field()!, { target: { value: "Quanto você pensou em gastar?" } });
    fireEvent.click(button("Enviar mensagem")!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    crmField("budget").focus();
    await act(async () => finish());
    expect(button("Qualificar lead")).toBeTruthy();
    expect(document.activeElement).toBe(crmField("budget"));
    vi.stubGlobal("fetch", answering(buildLevelFiveAttempt("problem", null, { stateVersion: 3 })));
    fireEvent.click(button("Qualificar lead")!);
    await waitFor(() => expect(field()).toBeTruthy());
    expect(document.activeElement).toBe(crmField("budget"));
  });

  it("offers the report once the lead is convinced and lets the conversation go on", async () => {
    const reporting = buildLevelFiveAttempt("handoff", "report");
    const fetch = answering({ ...reporting, stateVersion: 2, messages: said(reporting, ["user", "Quem decide a compra?"], ["assistant", "Sou eu mesma."]) }); vi.stubGlobal("fetch", fetch);
    const { unmount } = open(buildLevelFiveAttempt("offer"));
    expect(button("Escrever relatório")).toBeNull();
    unmount();
    open(reporting);
    fireEvent.change(field()!, { target: { value: "Quem decide a compra?" } });
    fireEvent.click(button("Enviar mensagem")!);
    expect(await within(log()).findByText("Sou eu mesma.")).toBeTruthy();
    expect(bodies(fetch).map(({ kind }) => kind)).toEqual(["message"]);
    expect(button("Escrever relatório")).toBeTruthy();
  });

  it("opens the report in the place of the field and gives the focus back to its button when it closes", () => {
    open(buildLevelFiveAttempt("handoff", "report"));
    fireEvent.change(field()!, { target: { value: "Mensagem começada" } });
    fireEvent.click(button("Escrever relatório")!);
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("region", { name: /Renata/ }));
    fireEvent.click(button("Fechar o relatório")!);
    expect(document.activeElement).toBe(button("Escrever relatório"));
    expect(field()).toHaveProperty("value", "Mensagem começada");
  });

  it("only sends the report with the six fields filled in, and names the ones that are missing", () => {
    open(buildLevelFiveAttempt("handoff", "report", { crm: { ...FULL_CRM, budget: "", pain: "  " } }));
    writeReport("Renata precisa de um computador.");
    expect(button("Enviar relatório")!.disabled).toBe(true);
    const described = report().getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)!.textContent).join(" ");
    for (const name of HANDOFF_FIELDS) expect(described.includes(getCrmFieldLabel(name, 5))).toBe(name === "budget" || name === "pain");
    fireEvent.change(crmField("budget"), { target: { value: "R$ 1.500" } });
    expect(button("Enviar relatório")!.disabled).toBe(true);
    fireEvent.change(crmField("pain"), { target: { value: "Trava toda semana" } });
    expect(button("Enviar relatório")!.disabled).toBe(false);
  });

  it("brings the unsent report back after the page reloads", () => {
    const { unmount } = open(buildLevelFiveAttempt("handoff", "report"));
    writeReport("Renata precisa de um computador.");
    unmount();
    open(buildLevelFiveAttempt("handoff", "report"));
    fireEvent.click(button("Escrever relatório")!);
    expect(report()).toHaveProperty("value", "Renata precisa de um computador.");
  });

  it("locks the CRM while the report is checked, and a refused one says why and how many are left", async () => {
    let finish!: () => void;
    const notice = "Renata não disse isto: “tem pressa”.";
    const refused = buildLevelFiveAttempt("handoff", "report", { stateVersion: 2, crm: FULL_CRM });
    const reply = answering({ ...refused, sale: { ...refused.sale!, handoff: { reportsLeft: 1, notice, result: null } } });
    const fetch = vi.fn((url, init) => new Promise((resolve) => { finish = () => resolve(reply(url, init)); })); vi.stubGlobal("fetch", fetch);
    open(buildLevelFiveAttempt("handoff", "report", { crm: FULL_CRM }));
    writeReport("Renata tem pressa.");
    const before = screen.getByRole("note").textContent;
    fireEvent.click(button("Enviar relatório")!); fireEvent.click(button("Enviar relatório")!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(crmField("pain")).toHaveProperty("disabled", true);
    expect(within(log()).queryByText("Renata tem pressa.")).toBeNull();
    await act(async () => finish());
    expect(bodies(fetch).map(({ kind, message }) => [kind, message])).toEqual([["diagnosis", "Renata tem pressa."]]);
    expect(screen.getByRole("alert").textContent).toBe(notice);
    expect(report()).toHaveProperty("value", "Renata tem pressa.");
    expect(screen.getByRole("note").textContent).not.toBe(before);
    expect(crmField("pain")).toHaveProperty("disabled", false);
  });

  it("says that the match ended because the report was refused, and leaves the focus on the way to the result", async () => {
    const notice = "Renata não disse isto: “tem pressa”.";
    const reporting = buildLevelFiveAttempt("handoff", "report", { phase: "boss", crm: FULL_CRM });
    vi.stubGlobal("fetch", answering({ ...reporting, stateVersion: 2, status: "game_over", sale: { ...reporting.sale!, gate: null, handoff: { reportsLeft: 0, notice, result: { crm: [], report: "Renata tem pressa.", wrongTimes: 0, meeting: null } } } }));
    open(reporting);
    writeReport("Renata tem pressa.");
    fireEvent.click(button("Enviar relatório")!);
    const forward = await screen.findByRole("button", { name: "Avançar para o resultado" });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(notice);
    expect(alert.textContent!.length).toBeGreaterThan(notice.length);
    expect(forward.getAttribute("aria-describedby")).toBe(alert.id);
    expect(document.activeElement).toBe(forward);
    fireEvent.click(forward);
    fireEvent.click(button("Ver conversa")!);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not put the focus on the way to the result when the match ends with a message to read", async () => {
    const offered = buildLevelFiveAttempt("offer");
    vi.stubGlobal("fetch", answering({ ...offered, stateVersion: 2, status: "game_over", messages: said(offered, ["user", "Então não."], ["assistant", "Deixa para lá."]) }));
    open(offered);
    fireEvent.change(field()!, { target: { value: "Então não." } });
    fireEvent.click(button("Enviar mensagem")!);
    const forward = await screen.findByRole("button", { name: "Avançar para o resultado" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.activeElement).not.toBe(forward);
  });

  it("tells a report that never left, because the conversation moved on in another tab, from a refused one", async () => {
    const notice = "O relatório não diz do que Renata precisa.";
    const stale = buildLevelFiveAttempt("handoff", "report", { crm: FULL_CRM });
    const moved = { ...stale, stateVersion: 3, sale: { ...stale.sale!, handoff: { reportsLeft: 1, notice, result: null } } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "state-conflict", error: "A tentativa mudou.", attempt: moved }, { status: 409 })));
    mocks.sync.mockResolvedValue({ ok: true, attempt: moved, journey: levelFive });
    open(stale);
    writeReport("Renata precisa de um computador.");
    fireEvent.click(button("Enviar relatório")!);
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
    expect(screen.getAllByRole("alert").map(({ textContent }) => textContent)).toEqual([expect.stringContaining(SIMULATION_UNSENT_REPORT_MESSAGE), notice]);
    expect(report()).toHaveProperty("value", "Renata precisa de um computador.");
  });

  it("goes from the approved report to the times of the closer, with the CRM closed", async () => {
    const approved = buildLevelFiveAttempt("handoff", "schedule", { stateVersion: 2, crm: FULL_CRM });
    vi.stubGlobal("fetch", answering({ ...approved, messages: said(approved, ["assistant", "Consigo na quinta de manhã."]) }));
    open(buildLevelFiveAttempt("handoff", "report", { crm: FULL_CRM }));
    writeReport("Renata precisa de um computador.");
    fireEvent.click(button("Enviar relatório")!);
    expect(await within(log()).findByText("Consigo na quinta de manhã.")).toBeTruthy();
    const group = await screen.findByRole("group", { name: /Renata/ });
    expect(within(group).getAllByRole("button").map(({ textContent }) => textContent)).toEqual(MEETING_SLOTS.map(({ label }) => startsUpper(label)));
    await waitFor(() => expect(document.activeElement).toBe(group));
    expect(field()).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Seu relatório" })).toBeNull();
    expect(crmField("pain")).toHaveProperty("disabled", true);
  });

  it("books one time on a double click, brings the choice back after a wrong one and ends on the right one", async () => {
    const choosing = buildLevelFiveAttempt("handoff", "schedule", { crm: FULL_CRM });
    const wrong = answering({ ...choosing, stateVersion: 2, messages: said(choosing, ["user", "Pode ser?"], ["assistant", "Nesse horário eu não posso."]) }); vi.stubGlobal("fetch", wrong);
    open(choosing);
    fireEvent.click(button(startsUpper(MEETING_SLOTS[1].label))!); fireEvent.click(button(startsUpper(MEETING_SLOTS[1].label))!);
    expect(await within(log()).findByText("Nesse horário eu não posso.")).toBeTruthy();
    expect(bodies(wrong)).toEqual([expect.objectContaining({ kind: "schedule", message: expect.stringContaining(MEETING_SLOTS[1].label) })]);
    expect(MEETING_SLOTS.filter(({ label }) => bodies(wrong)[0].message.includes(label))).toHaveLength(1);
    await waitFor(() => expect(button(startsUpper(MEETING_SLOTS[0].label))).toHaveProperty("disabled", false));
    expect(document.activeElement).toBe(screen.getByRole("group", { name: /Renata/ }));
    vi.stubGlobal("fetch", answering({ ...choosing, stateVersion: 3, status: "completed", sale: { ...choosing.sale!, gate: null, slots: null }, messages: said(choosing, ["user", "E na quinta cedo?"], ["assistant", "Combinado!"]) }));
    fireEvent.click(button(startsUpper(MEETING_SLOTS[0].label))!);
    expect(await within(log()).findByText("Combinado!")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Avançar para o resultado" })).toBeTruthy();
    expect(document.querySelector("canvas[aria-hidden]")).not.toBeNull();
  });

  it("offers the times again when the page reloads", () => {
    open(buildLevelFiveAttempt("handoff", "schedule"));
    expect(MEETING_SLOTS.every(({ label }) => button(startsUpper(label))?.disabled === false)).toBe(true);
  });
});
