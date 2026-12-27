import type { CompanyContextSummary } from "@/types/domain";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVELS } from "@/constants/levels";
import { LEVEL_ONE_DECISION_PROMPTS, LEVEL_TWO_INTRODUCTION_QUESTION, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { questionsLeftText } from "@/helpers/game/level-two-progress";
import { buildAttemptDiagnosis } from "./support/diagnosis-view";
import { buildAttempt, buildTurnResult } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { buildAttemptNegotiation } from "./support/attempt-negotiation";
import type { AttemptView } from "@/types/simulation";
import { openSimulationActions, selectSimulationAction } from "./support/simulation-ui";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [], averageTicket: 0, decisionCriteria: [] };
const mocks=vi.hoisted(()=>({crm:vi.fn(),start:vi.fn(),restart:vi.fn(),sync:vi.fn(),phase:vi.fn()}));
vi.mock("canvas-confetti",async()=>(await import("./support/level-zero-ui")).createConfettiMock());
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}));
vi.mock("@/actions/crm",()=>({recordCrmFieldAction:mocks.crm}));
vi.mock("@/actions/simulation",()=>({startSimulationAttemptAction:mocks.start,restartSimulationAttemptAction:mocks.restart,syncSimulationClockAction:mocks.sync}));
vi.mock("@/actions/game",()=>({setPhaseAction:mocks.phase}));
const journey=buildJourney({currentLevel:4,phase:"simulation"});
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
 mocks.phase.mockResolvedValue({ ok: true, journey: { ...journey, currentLevel: 5, phase: "briefing", version: 8 } });
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 7 }} initialAttempt={attempt} canTestAllLevels />);
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
 fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Anotação antes da troca" } });
 fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
 await waitFor(() => expect(mocks.crm).toHaveBeenCalledTimes(1));
 expect(mocks.phase).not.toHaveBeenCalled();
 await act(async () => confirm({ ok: true, attempt: buildAttempt({ crmVersion: 1, crm: { ...attempt.crm, pain: "Anotação antes da troca" } }) }));
 await waitFor(() => expect(mocks.phase).toHaveBeenCalledWith(expect.objectContaining({ levelId: 5, adminOverride: true })));
 expect(screen.queryByLabelText("Mensagem ao lead")).toBeNull();
 expect(screen.getByRole("heading", { name: "Nível 5 · O Fechamento" })).toBeTruthy();
});
it("does not change a level when admin CRM confirmation fails", async () => {
 mocks.crm.mockRejectedValueOnce(new Error("offline"));
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={attempt} canTestAllLevels />);
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
 fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Rascunho preservado" } });
 fireEvent.click(screen.getByRole("button", { name: "Voltar aos módulos" }));
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: O Fechamento" }));
 await screen.findAllByRole("alert");
 expect(mocks.phase).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
 expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Rascunho preservado");
});
it.each([false, true])("adopts refreshed journey before a start (previous rejection: %s)", async (rejectFirst) => {
 const initial = { ...journey, version: 7 };
 if (rejectFirst) mocks.start.mockResolvedValueOnce({ ok: false });
 mocks.start.mockResolvedValue({ ok: true, attempt });
 const { rerender } = render(<SimulationWorkspace companyContext={companyContext} initialJourney={initial} />);
 if (rejectFirst) { fireEvent.click(screen.getByRole("button", { name: "Iniciar simulação" })); await screen.findByRole("alert"); }
 rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...initial, version: 8 }} />);
 fireEvent.click(screen.getByRole("button", { name: "Iniciar simulação" }));
 await screen.findByPlaceholderText("Digite a próxima abordagem do SDR");
 expect(mocks.start.mock.calls.at(-1)![0].expectedJourneyVersion).toBe(8);
});
it("hydrates a refreshed active attempt without losing local CRM or message drafts", async () => {
 const { rerender } = render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 7 }} initialAttempt={attempt} />);
 fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Rascunho local" } });
 fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), { target: { value: "Pergunta ainda não enviada" } });
 const next = buildAttempt({ stateVersion: 2, crmVersion: 1, crm: { ...attempt.crm, authority: "Diretora" }, messages: [{ id: "remote", role: "assistant", content: "Mensagem confirmada em outra aba" }] });
 rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 8 }} initialAttempt={next} />);
 expect(await screen.findByText("Mensagem confirmada em outra aba")).toBeTruthy();
 expect(screen.getByLabelText("Dor")).toHaveProperty("value", "Rascunho local");
 expect(screen.getByLabelText("Autoridade")).toHaveProperty("value", "Diretora");
 expect(screen.getByPlaceholderText("Digite a próxima abordagem do SDR")).toHaveProperty("value", "Pergunta ainda não enviada");
 expect(mocks.crm).not.toHaveBeenCalled();
});
it.each([true, false])("archives local CRM before adopting another attempt or its absence (%s)", async (hasAttempt) => {
 const { rerender } = render(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 7 }} initialAttempt={attempt} />);
 fireEvent.change(screen.getByLabelText("Dor"), { target: { value: "Anotação da tentativa anterior" } });
 fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"), { target: { value: "Mensagem ainda em revisão" } });
 const next = hasAttempt ? buildAttempt({ id: "33333333-3333-4333-8333-333333333333", messages: [{ id: "new", role: "assistant", content: "Nova tentativa remota" }] }) : null;
 rerender(<SimulationWorkspace companyContext={companyContext} initialJourney={{ ...journey, version: 8 }} initialAttempt={next} />);
 expect(await screen.findByText("Anotação da tentativa anterior")).toBeTruthy();
 if (hasAttempt) {
  expect(screen.getByText("Nova tentativa remota")).toBeTruthy();
  expect(screen.getByPlaceholderText("Digite a próxima abordagem do SDR")).toHaveProperty("value", "Mensagem ainda em revisão");
 }
 else expect(screen.getByRole("button", { name: "Iniciar simulação" })).toBeTruthy();
 expect(mocks.crm).not.toHaveBeenCalled();
});
function renderWorkspace(){return render(<SimulationWorkspace companyContext={companyContext} initialJourney={journey} initialAttempt={attempt}/>);}
function send(text:string){fireEvent.change(screen.getByPlaceholderText("Digite a próxima abordagem do SDR"),{target:{value:text}});fireEvent.click(screen.getByRole("button",{name:"Enviar mensagem"}));}
function response(request:Record<string,unknown>,version=1){const result=buildTurnResult(String(request.requestId),buildAttempt({stateVersion:version,messages:[{id:"u",role:"user",content:String(request.message)},{id:"a",role:"assistant",content:"Confirmado"}]}));return new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`);}
beforeEach(()=>{Object.defineProperty(HTMLElement.prototype,"scrollIntoView",{configurable:true,value:vi.fn()});mocks.crm.mockImplementation(async(input)=>({ok:true,attempt:buildAttempt({crmVersion:input.expectedCrmVersion+1,crm:{...attempt.crm,...input.patch}})}));mocks.sync.mockResolvedValue({ok:true,attempt,journey});});
afterEach(()=>{Reflect.deleteProperty(HTMLElement.prototype,"scrollIntoView");vi.useRealTimers();vi.clearAllMocks();vi.unstubAllGlobals();vi.restoreAllMocks();});
it("preserves persisted session across final and sends only v2 authority-free requests",async()=>{
 const fetch=vi.fn().mockImplementation(async(_url,init)=>response(JSON.parse(init.body)));vi.stubGlobal("fetch",fetch);renderWorkspace();
 send("primeira");await waitFor(()=>expect(screen.getByPlaceholderText("Digite a próxima abordagem do SDR")).toHaveProperty("value",""));
 send("segunda");await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));
 const [first,second]=fetch.mock.calls.map(([,init])=>JSON.parse(init.body));
 expect(first.sessionId).toBe(attempt.id);expect(second.sessionId).toBe(attempt.id);expect(second.expectedStateVersion).toBe(1);expect(second.requestId).not.toBe(first.requestId);
 expect(Object.keys(first).sort()).toEqual(["expectedStateVersion","kind","message","requestId","sessionId"]);
});
it("saves blur before chat and while generation is pending without discarding edits",async()=>{
 let complete!:(response:Response)=>void;const fetch=vi.fn().mockImplementation(()=>new Promise<Response>(resolve=>{complete=resolve;}));vi.stubGlobal("fetch",fetch);renderWorkspace();
 const field=screen.getByRole("textbox",{name:"Autoridade"});fireEvent.change(field,{target:{value:"Diretor"}});fireEvent.blur(field);
 await waitFor(()=>expect(mocks.crm).toHaveBeenCalledTimes(1));send("pergunta");await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
 fireEvent.change(field,{target:{value:"Conselho"}});fireEvent.blur(field);await waitFor(()=>expect(mocks.crm).toHaveBeenCalledTimes(2));
 await act(async()=>complete(response(JSON.parse(fetch.mock.calls[0][1].body))));
 expect(field).toHaveProperty("value","Conselho");
});
it("keeps draft and retries the identical request after losing response",async()=>{
 const fetch=vi.fn().mockRejectedValueOnce(new Error("network")).mockImplementationOnce(async(_url,init)=>response(JSON.parse(init.body)));vi.stubGlobal("fetch",fetch);renderWorkspace();
 send("pergunta");await screen.findByRole("alert");expect(screen.getByPlaceholderText("Digite a próxima abordagem do SDR")).toHaveProperty("value","pergunta");
 fireEvent.click(screen.getByRole("button",{name:"Enviar mensagem"}));await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
});
it("waits for CRM confirmation before invoking the chat transport",async()=>{
 let confirm!:(value:unknown)=>void;mocks.crm.mockImplementationOnce(()=>new Promise(resolve=>{confirm=resolve;}));const fetch=vi.fn().mockImplementation(async(_url,init)=>response(JSON.parse(init.body)));vi.stubGlobal("fetch",fetch);renderWorkspace();
 const field=screen.getByRole("textbox",{name:"Dor"});fireEvent.change(field,{target:{value:"Retrabalho"}});fireEvent.blur(field);send("pergunta");
 expect(fetch).not.toHaveBeenCalled();await act(async()=>confirm({ok:true,attempt:buildAttempt({crmVersion:1,crm:{...attempt.crm,pain:"Retrabalho"}})}));await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
});
it("shows only allowed preparation transitions and sends expected journey version",async()=>{
 const briefing={...journey,phase:"briefing" as const,version:7};mocks.phase.mockResolvedValue({ok:true,journey:{...briefing,phase:"warmup",version:8}});
 render(<SimulationWorkspace companyContext={companyContext} initialJourney={briefing}/>);
 expect(screen.queryByRole("button",{name:"Ir para Boss fight"})).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"Avançar"}));await waitFor(()=>expect(mocks.phase).toHaveBeenCalledWith({action:"set-phase",levelId:4,phase:"warmup",expectedJourneyVersion:7}));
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
 send("Qual prioridade?");await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));fireEvent.change(screen.getByLabelText("Dor"),{target:{value:"Rascunho durante resposta"}});
 const result=buildTurnResult(JSON.parse(fetch.mock.calls[0][1].body).requestId,buildAttempt({status:"completed",stateVersion:1}));result.journey={...journey,version:1,bossFightsUnlocked:{...journey.bossFightsUnlocked,4:true},recoveryWinsNeeded:0};
 await act(async()=>finish(new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`)));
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
 fireEvent.change(screen.getByLabelText("Dor"),{target:{value:"Rascunho sem blur"}});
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
    const stages = [{ id: "today" as const, done: true }, { id: "obstacle" as const, done: true }, { id: "goal" as const, done: true }];
    const talk = [opening, { id: "u", role: "user" as const, content: "Oi!" }, { id: "a", role: "assistant" as const, content: "Pode sim!" }];
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(JSON.parse(init.body).requestId,
      { ...levelTwoAttempt([...talk, { id: "r", role: "assistant", content: "O que você me indica?" }], 2), diagnosis: buildAttemptDiagnosis({ stages, moment: "ready" }) }))}\n\n`)));
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={levelTwoJourney} initialAttempt={{ ...levelTwoAttempt(talk), diagnosis: buildAttemptDiagnosis() }} />);
    expect(screen.queryByRole("button", { name: "Escrever diagnóstico" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Mensagem ao lead"), { target: { value: "O que você espera resolver?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    const field = await screen.findByLabelText("Seu diagnóstico");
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
  // Level four is the one whose conversation opens with the lead, so the generic result flow runs on it.
  const wonLevelFour = buildJourney({ currentLevel: 5, phase: "briefing", completedLevels: [0, 1, 2, 3, 4], version: 2 });
  async function win(phase: "simulation" | "boss") {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url, init) => {
      const result = buildTurnResult(JSON.parse(init.body).requestId, buildAttempt({ levelId: 4, phase, status: "completed", stateVersion: 1 }));
      result.journey = phase === "boss" ? wonLevelFour : { ...wonLevelFour, currentLevel: 4, phase, completedLevels: [0, 1, 2, 3] };
      return new Response(`event: final\ndata: ${JSON.stringify(result)}\n\n`);
    }));
    render(<SimulationWorkspace companyContext={companyContext} initialJourney={buildJourney({ currentLevel: 4, phase })} initialAttempt={buildAttempt({ levelId: 4, phase })} />);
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
  fireEvent.click(screen.getByRole("button", { name: "Abrir módulo: A Oportunidade" }));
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
