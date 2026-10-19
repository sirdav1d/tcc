import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { buildAttempt, buildTurnResult } from "./support/attempt";
import { useSimulationSession } from "@/hooks/use-simulation-session";
import { buildJourney } from "./support/simulation";

vi.mock("@/actions/simulation", () => ({ syncSimulationClockAction: vi.fn(), restartSimulationAttemptAction: vi.fn() }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

function createController(input = "Qual é a prioridade?") {
  const hook = renderHook(() => useSimulationController(
    buildJourney({ currentLevel: 4, phase: "simulation" }), buildAttempt(), () => undefined, () => undefined,
  ));
  act(() => hook.result.current.session.setInput(input));
  return hook;
}

async function retryAfterRefresh(result: ReturnType<typeof createController>["result"]) {
  await act(() => result.current.submitMessage());
  act(() => result.current.receiveAuthority(buildJourney({ version: 2 }), buildAttempt({ stateVersion: 2 })));
  await act(() => result.current.submitMessage());
}

it("renews a definitely rejected request using the authoritative version without editing its message", async () => {
  const sent: Array<{ requestId: string; expectedStateVersion: number; message: string }> = [];
  vi.stubGlobal("fetch", vi.fn(async (_url, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ code: "state-conflict", attempt: buildAttempt({ stateVersion: 1 }) }, { status: 409 });
  }));
  const { result } = createController();
  await act(() => result.current.submitMessage());
  expect(result.current.session.attempt.stateVersion).toBe(1);
  await act(() => result.current.submitMessage());
  expect(sent).toHaveLength(2);
  expect(sent[1].expectedStateVersion).toBe(1);
  expect(sent[1].requestId).not.toBe(sent[0].requestId);
  expect(sent[1].message).toBe(sent[0].message);
});

it("retains the request identity and version after a lost response so a retry can replay it", async () => {
  const sent: Array<{ requestId: string; expectedStateVersion: number; message: string }> = [];
  vi.stubGlobal("fetch", vi.fn(async (_url, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    throw new Error("response lost");
  }));
  const { result } = createController();
  await act(() => result.current.submitMessage());
  await act(() => result.current.submitMessage());
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
});

it("does not restore an older journey when a delayed matching final follows newer authority", () => {
  const { result } = renderHook(() => useSimulationSession(
    buildJourney({ currentLevel: 4, phase: "simulation", version: 0 }), buildAttempt(),
  ));
  act(() => result.current.setInput("Qual é a prioridade?"));
  const pending = result.current.prepareRequest();
  act(() => {
    result.current.hydrate(buildAttempt({ stateVersion: 2 }));
    result.current.setJourney(buildJourney({ currentLevel: 4, phase: "simulation", version: 2 }));
    result.current.setInput("Rascunho escrito enquanto aguardava");
  });
  act(() => result.current.applyResult(buildTurnResult(pending.requestId, buildAttempt({ stateVersion: 1 }))));
  expect(result.current.attempt.stateVersion).toBe(2);
  expect(result.current.journey.version).toBe(2);
  expect(result.current.input).toBe("Rascunho escrito enquanto aguardava");
});

it.each(["state-conflict", "turn-not-replayable"])("renews %s even without a usable projection over HTTP and SSE", async (code) => {
  for (const transport of ["http", "sse"]) {
    const sent: Array<{ requestId: string; expectedStateVersion: number }> = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      const payload = { code, attempt: { id: "invalid" } };
      return transport === "http" ? Response.json(payload, { status: 409 })
        : new Response(`event: error\ndata: ${JSON.stringify(payload)}\n\n`);
    }));
    const { result, unmount } = createController("Mensagem preservada");
    await retryAfterRefresh(result);
    expect(sent[1].requestId).not.toBe(sent[0].requestId);
    expect(sent[1].expectedStateVersion).toBe(2);
    expect(result.current.session.input).toBe("Mensagem preservada");
    unmount();
  }
});

it.each(["invalid-http", "invalid-final", "unknown-error", "empty-stream"])("preserves replay identity after %s despite newer authority", async (mode) => {
  const sent: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    if (mode === "invalid-http") return new Response("broken", { status: 502 });
    const body = mode === "invalid-final" ? "event: final\ndata: {}\n\n"
      : mode === "unknown-error" ? 'event: error\ndata: {"code":"unknown"}\n\n' : "";
    return new Response(body);
  }));
  const { result } = createController("Mensagem preservada");
  await retryAfterRefresh(result);
  expect(sent[1]).toEqual(sent[0]);
});

it.each(["attempt", "journey", "crm"])("rejects the entire final authority when only %s is stale", (stale) => {
  const { result } = renderHook(() => useSimulationSession(buildJourney({ version: 2 }), buildAttempt({ stateVersion: 2, crmVersion: 2 })));
  act(() => result.current.setInput("Mensagem enviada"));
  const request = result.current.prepareRequest();
  const final = buildTurnResult(request.requestId, buildAttempt({ stateVersion: stale === "attempt" ? 1 : 3, crmVersion: stale === "crm" ? 1 : 2 }));
  final.journey = buildJourney({ version: stale === "journey" ? 1 : 3 });
  act(() => result.current.applyResult(final));
  expect(result.current.attempt.stateVersion).toBe(2);
  expect(result.current.journey.version).toBe(2);
  expect(result.current.prepareRequest().requestId).not.toBe(request.requestId);
});

it("preserves a newly edited message when a current final confirms the earlier message", () => {
  const { result } = renderHook(() => useSimulationSession(buildJourney(), buildAttempt()));
  act(() => result.current.setInput("Mensagem enviada"));
  const request = result.current.prepareRequest();
  act(() => result.current.setInput("Próxima pergunta"));
  act(() => result.current.applyResult(buildTurnResult(request.requestId, buildAttempt({ stateVersion: 1 }))));
  expect(result.current.attempt.stateVersion).toBe(1);
  expect(result.current.input).toBe("Próxima pergunta");
});

it("keeps refreshed authority and local CRM/message edits when an in-flight controller receives an older final", async () => {
  let finish!: (response: Response) => void;
  let requestId = "";
  vi.stubGlobal("fetch", vi.fn((_url, init: RequestInit) => {
    requestId = JSON.parse(String(init.body)).requestId;
    return new Promise<Response>((resolve) => { finish = resolve; });
  }));
  const { result } = createController("Mensagem enviada");
  let pending!: Promise<void>;
  await act(async () => { pending = result.current.submitMessage(); });
  const latest = buildAttempt({ stateVersion: 2, crmVersion: 2, messages: [{ id: "latest", role: "assistant", content: "Pergunta confirmada" }] });
  act(() => {
    result.current.receiveAuthority(buildJourney({ version: 2 }), latest);
    result.current.session.setInput("Pergunta em edição");
    result.current.crm.updateField("notes", "Rascunho CRM local");
  });
  await act(async () => {
    finish(new Response(`event: final\ndata: ${JSON.stringify(buildTurnResult(requestId, buildAttempt({ stateVersion: 1 })))}\n\n`));
    await pending;
  });
  expect(result.current.session.attempt).toEqual(latest);
  expect(result.current.session.journey.version).toBe(2);
  expect(result.current.session.messages).toEqual(latest.messages);
  expect(result.current.session.input).toBe("Pergunta em edição");
  expect(result.current.crm.crm.notes).toBe("Rascunho CRM local");
  expect(result.current.session.prepareRequest()).toMatchObject({ expectedStateVersion: 2, message: "Pergunta em edição" });
  expect(result.current.session.prepareRequest().requestId).not.toBe(requestId);
});
