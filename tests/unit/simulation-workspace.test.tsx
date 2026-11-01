import type { CompanyContextSummary } from "@/types/domain";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { buildAttempt, buildTurnResult } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { openSimulationActions, selectSimulationAction } from "./support/simulation-ui";

const companyContext: CompanyContextSummary = { market: "SaaS B2B", icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, canConfigure: false, productPainPoints: [], commonObjections: [], averageTicket: 0, decisionCriteria: [] };
const mocks=vi.hoisted(()=>({crm:vi.fn(),start:vi.fn(),restart:vi.fn(),sync:vi.fn(),phase:vi.fn()}));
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
 expect(Object.keys(first).sort()).toEqual(["expectedStateVersion","message","requestId","sessionId"]);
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
 fireEvent.click(screen.getByRole("button",{name:departure==="restart"?"Repetir simulação":"Avançar"}));
 await waitFor(()=>expect(departure==="restart"?mocks.restart:mocks.phase).toHaveBeenCalledTimes(1));
 expect(mocks.crm).not.toHaveBeenCalled();expect(screen.getByText("Rascunho durante resposta")).toBeTruthy();
});
it("serializes synchronization so restart cannot overtake its response",async()=>{
 let finish!:(value:unknown)=>void;mocks.sync.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));renderWorkspace();
 await selectSimulationAction("Sincronizar tentativa");
 await openSimulationActions();
 const restart=screen.getByRole("menuitem",{name:"Reiniciar sessão"});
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
