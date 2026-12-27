import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { buildAttempt, buildLevelFiveAttempt, buildSaleAttempt, buildTurnResult } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import type { AttemptView } from "@/types/simulation";

const mocks = vi.hoisted(() => ({ sync: vi.fn(), restart: vi.fn(), crm: vi.fn() }));
vi.mock("@/actions/simulation", () => ({ syncSimulationClockAction: mocks.sync, restartSimulationAttemptAction: mocks.restart }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: mocks.crm }));
const journey = buildJourney({ currentLevel: 5, phase: "simulation" });
function controller(attempt = buildAttempt()) {
  return renderHook(() => useSimulationController(journey, attempt, () => undefined, () => undefined)).result;
}
async function send(result: ReturnType<typeof controller>) {
  act(() => result.current.session.setInput("Qual é a prioridade?"));
  await act(() => result.current.submitMessage());
}
beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("simulation controller recovery", () => {
  it("preserves the draft and quota details after HTTP admission rejection", async () => {
    const usage = { code: "ai-limit-reached", error: "Limite atingido", href: "/perfil", limit: 0, used: 45, renewsAt: "2026-10-01T03:00:00Z" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "Limite atingido", aiUsage: usage }, { status: 429 })));
    const result = controller(); await send(result);
    expect(result.current.stream.streamState).toMatchObject({ status: "error", aiUsage: usage });
    expect(result.current.session.input).toBe("Qual é a prioridade?");
    expect(result.current.pending).toBe(false);
  });
  it.each(["invalid-json", "invalid-attempt", "absent-attempt", "older-attempt", "newer-attempt"])("handles HTTP conflict %s without replacing state with unvalidated or older data", async (mode) => {
    const attempts: Record<string, unknown> = { "invalid-attempt": { id: "invalid" }, "older-attempt": buildAttempt({ stateVersion: 1 }), "newer-attempt": buildAttempt({ stateVersion: 3 }) };
    const response = mode === "invalid-json" ? new Response("broken", { status: 502 }) : Response.json({ code: "state-conflict", attempt: attempts[mode] }, { status: 409 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    const result = controller(buildAttempt({ stateVersion: 2 })); await send(result);
    expect(result.current.session.attempt.stateVersion).toBe(mode === "newer-attempt" ? 3 : 2);
    expect(result.current.stream.streamState.status).toBe("error");
    expect(result.current.session.input).toBe("Qual é a prioridade?");
  });
  it.each([
    "event: ignored\ndata: {}\n\n",
    "event: token\ndata: {}\n\n",
    "event: token\ndata: null\n\n",
    "event: final\ndata: {}\n\n",
    "event: final\ndata: broken\n\n",
    "event: error\ndata: {\"code\":\"state-conflict\",\"attempt\":null}\n\n",
    "event: token\n\n",
  ])("keeps the draft after a stream without a valid final commit", async (body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));
    const result = controller(); await send(result);
    expect(result.current.session.input).toBe("Qual é a prioridade?");
    expect(["error", "interrupted"]).toContain(result.current.stream.streamState.status);
    expect(result.current.session.attempt.stateVersion).toBe(0);
  });
  it.each(["rejected", "offline"])("keeps current state when synchronization is %s", async (mode) => {
    if (mode === "offline") mocks.sync.mockRejectedValueOnce(new Error("offline"));
    else mocks.sync.mockResolvedValueOnce({ ok: false });
    const result = controller(); await act(() => result.current.synchronize());
    expect(result.current.session.attempt).toEqual(buildAttempt());
    expect(result.current.stream.streamState.status).toBe("error");
    expect(result.current.pending).toBe(false);
  });
  it("limpa o erro do envio só quando a atualização funciona", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "A conversa mudou" }, { status: 409 })));
    const result = controller(); await send(result);
    mocks.sync.mockResolvedValueOnce({ ok: false });
    await act(() => result.current.synchronize());
    expect(result.current.stream.streamState.status).toBe("error");
    mocks.sync.mockResolvedValueOnce({ ok: true, journey, attempt: buildAttempt() });
    await act(() => result.current.synchronize());
    expect(result.current.stream.streamState.status).toBe("idle");
  });
  it("mostra a falha de conexão só no alerta, sem trocar o feedback do treino", async () => {
    const result = controller();
    const training = result.current.session.feedback;
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await send(result);
    expect(result.current.stream.streamState.status).toBe("interrupted");
    expect(result.current.session.feedback).toBe(training);

    for (const [mock, recover] of [[mocks.sync, () => result.current.synchronize()], [mocks.restart, () => result.current.restart()]] as const) {
      mock.mockResolvedValueOnce({ ok: false });
      await act(recover);
      expect(result.current.stream.streamState.status).toBe("error");
      expect(result.current.session.feedback).toBe(training);
      mock.mockResolvedValueOnce({ ok: true, journey, attempt: buildAttempt() });
      await act(recover);
      expect(result.current.stream.streamState.status).toBe("idle");
      expect(result.current.session.feedback).toBe(training);
    }
  });
  it.each(["rejected", "offline"])("preserves the attempt when restart is %s", async (mode) => {
    if (mode === "offline") mocks.restart.mockRejectedValueOnce(new Error("offline"));
    else mocks.restart.mockResolvedValueOnce({ ok: false });
    const result = controller(); await act(() => result.current.restart());
    expect(result.current.session.attempt.id).toBe(buildAttempt().id);
    expect(result.current.stream.streamState.status).toBe("error");
    expect(result.current.pending).toBe(false);
  });
  it("prevents empty, terminal and duplicate pending submissions", async () => {
    let finish!: (value: Response) => void;
    const fetch = vi.fn().mockImplementation(() => new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal("fetch", fetch);
    const result = controller(); await act(() => result.current.submitMessage());
    expect(fetch).not.toHaveBeenCalled();
    act(() => result.current.session.setInput("pergunta"));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.submitMessage(); });
    await act(() => result.current.submitMessage());
    await act(() => result.current.synchronize());
    await act(() => result.current.restart());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(mocks.sync).not.toHaveBeenCalled(); expect(mocks.restart).not.toHaveBeenCalled();
    await act(async () => { finish(new Response("")); await pending; });
    const terminal = controller(buildAttempt({ status: "completed" }));
    await send(terminal); expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("message field while the lead replies", () => {
  async function sending(fetch: ReturnType<typeof vi.fn>) {
    vi.stubGlobal("fetch", fetch);
    const result = controller();
    act(() => result.current.session.setInput("Qual é a prioridade?"));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.submitMessage(); });
    return { result, pending };
  }

  it("empties the field on send, so the next message starts clean", async () => {
    let finish!: (value: Response) => void;
    const fetch = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const { result, pending } = await sending(fetch);
    expect(result.current.session.input).toBe("");
    act(() => result.current.session.setInput("E quem decide?"));
    const { requestId } = JSON.parse(fetch.mock.calls[0][1].body);
    await act(async () => { finish(new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(requestId, buildAttempt({ stateVersion: 1 })))}\n\n`)); await pending; });
    expect(result.current.session.input).toBe("E quem decide?");
  });

  it("brings the message back before what was typed meanwhile when the send fails", async () => {
    let fail!: (error: Error) => void;
    const { result, pending } = await sending(vi.fn().mockImplementation(() => new Promise<Response>((_resolve, reject) => { fail = reject; })));
    act(() => result.current.session.setInput("E quem decide?"));
    await act(async () => { fail(new Error("offline")); await pending; });
    expect(result.current.session.input).toBe("Qual é a prioridade?\nE quem decide?");
  });
});

describe("explicit introduction message", () => {
  it("sends an explicit message once when it is submitted twice in the same tick", async () => {
    let finish!: (value: Response) => void;
    const fetch = vi.fn().mockImplementation(() => new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal("fetch", fetch);
    const result = controller();
    let first!: Promise<void>, second!: Promise<void>;
    await act(async () => { first = result.current.submitMessage("Oi, sou David."); second = result.current.submitMessage("Oi, sou David."); await Promise.resolve(); });
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => { finish(new Response("")); await Promise.all([first, second]); });
  });

  it("sends the explicit message and neither sends nor loses the typed draft", async () => {
    const fetch = vi.fn().mockImplementation(async (_url, init) => {
      const request = JSON.parse(init.body);
      return new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(request.requestId, buildAttempt({ stateVersion: 1, messages: [{ id: "u", role: "user", content: request.message }] })))}\n\n`);
    });
    vi.stubGlobal("fetch", fetch);
    const result = controller();
    act(() => result.current.session.setInput("Rascunho do SDR"));
    await act(() => result.current.submitMessage("Oi, sou David, da Cernify."));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body).message).toBe("Oi, sou David, da Cernify.");
    expect(result.current.session.input).toBe("Rascunho do SDR");
  });
});

describe("simulation controller lead opening", () => {
  const levelOne = (overrides = {}) => buildAttempt({ levelId: 1, messages: [], ...overrides });
  const opened = levelOne({ stateVersion: 1, messages: [{ id: `${levelOne().id}:opening`, role: "assistant", content: "Oi, vocês montam PC?" }] });
  const body = `event: lead\ndata: {"name":"Carla Dias"}\n\nevent: token\ndata: {"text":"Oi, vocês montam PC?"}\n\nevent: opened\ndata: ${JSON.stringify({ attempt: opened })}\n\n`;

  it("requests the opening once for a level 1 attempt without messages and hydrates the opened attempt", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(body)); vi.stubGlobal("fetch", fetch);
    const result = controller(levelOne());
    await vi.waitFor(() => expect(result.current.session.attempt.stateVersion).toBe(1));
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe("/api/simulations/opening");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ sessionId: levelOne().id });
    expect(result.current.session.messages).toEqual(opened.messages);
    expect(result.current.lead?.name).toBe("Carla Dias");
    expect(result.current.pending).toBe(false);
  });
  it.each([buildAttempt(), opened, levelOne({ status: "completed" })])("does not request an opening otherwise", async (attempt) => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    controller(attempt); await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(fetch).not.toHaveBeenCalled();
  });
  it("shows the error and retries the opening on demand", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(new Response(body)); vi.stubGlobal("fetch", fetch);
    const result = controller(levelOne());
    await vi.waitFor(() => expect(result.current.stream.streamState.status).toBe("interrupted"));
    await act(() => result.current.openConversation());
    expect(result.current.session.attempt.stateVersion).toBe(1);
  });
  it("requests a new opening once after restarting and drops the previous lead", async () => {
    const fresh = levelOne({ id: "22222222-2222-4222-8222-222222222222" });
    mocks.restart.mockResolvedValue({ ok: true, attempt: fresh });
    mocks.crm.mockResolvedValue({ ok: true });
    const answered = async (_url: string, init: RequestInit) => {
      const turn = buildTurnResult(JSON.parse(String(init.body)).requestId, levelOne({ stateVersion: 2, messages: opened.messages }));
      return new Response(`event: final\ndata: ${JSON.stringify({ ...turn, evaluation: { ...turn.evaluation, feedback: "Feedback da tentativa anterior" } })}\n\n`);
    };
    const fetch = vi.fn().mockResolvedValueOnce(new Response(body)).mockImplementationOnce(answered).mockImplementation(() => new Promise<Response>(() => undefined)); vi.stubGlobal("fetch", fetch);
    const result = controller(levelOne());
    await vi.waitFor(() => expect(result.current.lead?.name).toBe("Carla Dias"));
    await send(result);
    expect(result.current.session.feedback).toBe("Feedback da tentativa anterior");
    await act(() => result.current.restart());
    expect(result.current.lead).toBeNull();
    expect(result.current.session.feedback).not.toContain("tentativa anterior");
    expect(result.current.session.feedback).toContain("Confirme o perfil do lead");
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ sessionId: fresh.id });
    expect(result.current.lead).toBeNull();
  });
});

describe("level two diagnosis turn", () => {
  it("sends the written diagnosis as a diagnosis turn that leaves the chat alone", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const talking = buildAttempt({ levelId: 2 });
    const result = controller(talking);
    act(() => result.current.session.setInput("Qual é a prioridade?"));
    await act(() => result.current.submitDiagnosis("Ela precisa de mais memória para jogar."));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toMatchObject({ message: "Ela precisa de mais memória para jogar.", kind: "diagnosis" });
    expect(result.current.session.input).toBe("Qual é a prioridade?");
    expect(result.current.session.messages).toEqual(talking.messages);
  });
});

describe("turn of a button in the place of the field", () => {
  it("adopts the offer sent from another tab instead of sending it twice", async () => {
    const sent = buildSaleAttempt("offer", null, { stateVersion: 2 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "state-conflict", error: "Conflito", attempt: sent }, { status: 409 })));
    mocks.sync.mockResolvedValueOnce({ ok: true, attempt: sent, journey: buildJourney({ currentLevel: 4, phase: "simulation", version: 1 }) });
    const result = controller(buildSaleAttempt("problem", "send-offer"));
    act(() => result.current.session.setInput("E a garantia?"));
    await act(() => result.current.submitGate("offer", "Segue a sua proposta."));
    expect(result.current.session.attempt.sale).toMatchObject({ moment: "offer", gate: null });
    expect(result.current.session.input).toBe("E a garantia?");
    expect(result.current.stream.streamState.status).toBe("idle");
  });
  it("repeats the same request after a lost connection and adopts the first decision when the player changes their mind", async () => {
    const ended = buildAttempt({ levelId: 1, status: "completed", stateVersion: 1 });
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json({ code: "state-conflict", error: "Conflito", attempt: ended }, { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = controller(buildAttempt({ levelId: 1, messages: [{ id: "o", role: "assistant", content: "Oi" }] }));
    await act(() => result.current.submitGate("qualify", "Conseguimos te atender!"));
    await act(() => result.current.submitGate("qualify", "Conseguimos te atender!"));
    await act(() => result.current.submitGate("disqualify", "Hoje não conseguimos te atender."));
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies.map((body) => body.kind)).toEqual(["qualify", "qualify", "disqualify"]);
    expect(bodies[1].requestId).toBe(bodies[0].requestId);
    expect(bodies[2].requestId).not.toBe(bodies[0].requestId);
    expect(result.current.session.attempt.status).toBe("completed");
  });
  it.each(["with", "without"])("brings the journey and drops the previous feedback after a conflict %s the attempt", async (mode) => {
    const ended = buildAttempt({ levelId: 1, status: "completed", stateVersion: 1 });
    const next = buildJourney({ currentLevel: 1, phase: "simulation", version: 5, consecutiveSimulationWins: 4 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "state-conflict", error: "Conflito", attempt: mode === "with" ? ended : null }, { status: 409 })));
    mocks.sync.mockResolvedValue({ ok: true, attempt: ended, journey: next });
    const result = controller(buildAttempt({ levelId: 1, messages: [{ id: "o", role: "assistant", content: "Oi" }] }));
    expect(result.current.session.feedback).not.toBe("");
    await act(() => result.current.submitGate("disqualify", "Hoje não conseguimos te atender."));
    expect(result.current.session.attempt.status).toBe("completed");
    expect(result.current.session.journey).toEqual(next);
    expect(result.current.session.feedback).toBe("");
    expect(result.current.stream.streamState.status).toBe("idle");
  });
});

describe("level five handoff", () => {
  const final = (request: { requestId: string }, attempt: AttemptView) => new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(request.requestId, attempt))}\n\n`);
  const reporting = buildLevelFiveAttempt("handoff", "report");

  it("saves the CRM before the report and locks it until the answer", async () => {
    let finish!: (value: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })); vi.stubGlobal("fetch", fetch);
    const order: string[] = [];
    mocks.crm.mockImplementationOnce(async ({ patch }) => { order.push("crm"); return { ok: true, attempt: { ...reporting, crmVersion: 1, crm: { ...reporting.crm, ...patch } } }; });
    const result = controller(reporting);
    act(() => result.current.crm.updateField("budget", "R$ 1.500"));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.submitReport("Ela precisa de um computador."); });
    order.push(...fetch.mock.calls.map(() => "report"));
    expect(order).toEqual(["crm", "report"]);
    expect(result.current.reporting).toBe(true);
    const request = JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(request).toMatchObject({ kind: "diagnosis", message: "Ela precisa de um computador." });
    await act(async () => { finish(final(request, buildLevelFiveAttempt("handoff", "report", { stateVersion: 2, crmVersion: 1 }))); await pending; });
    expect(result.current.reporting).toBe(false);
  });

  it("sends nothing while the CRM cannot be saved, says so and keeps the message", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    mocks.crm.mockResolvedValueOnce({ ok: false, error: "Falha ao salvar" });
    const result = controller(reporting);
    act(() => { result.current.crm.updateField("budget", "R$ 1.500"); result.current.session.setInput("E a garantia?"); });
    await act(() => result.current.submitMessage());
    expect(fetch).not.toHaveBeenCalled();
    expect(result.current.stream.streamState.status).toBe("error");
    expect(result.current.session.input).toBe("E a garantia?");
    expect(result.current.session.messages).toEqual(reporting.messages);
    expect(result.current.pending).toBe(false);
  });

  it("books the meeting even with an edit the closed CRM never took, and archives it on the way out", async () => {
    const choosing = buildLevelFiveAttempt("handoff", "schedule");
    const fetch = vi.fn(async (_url, init) => final(JSON.parse(init.body), { ...choosing, stateVersion: 2, status: "completed" })); vi.stubGlobal("fetch", fetch);
    mocks.crm.mockClear();
    const preserve = vi.fn();
    const { result } = renderHook(() => useSimulationController(journey, choosing, preserve, () => undefined));
    act(() => result.current.crm.updateField("pain", "Tarde demais"));
    await act(() => result.current.submitGate("schedule", "Renata, quinta-feira, 08/01, às 10h?"));
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(() => result.current.prepareDeparture());
    expect(mocks.crm).not.toHaveBeenCalled();
    expect(preserve).toHaveBeenCalledWith(expect.objectContaining({ fields: { pain: "Tarde demais" } }));
  });
});
