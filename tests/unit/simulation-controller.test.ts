import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";

const mocks = vi.hoisted(() => ({ sync: vi.fn(), restart: vi.fn(), crm: vi.fn() }));
vi.mock("@/actions/simulation", () => ({ syncSimulationClockAction: mocks.sync, restartSimulationAttemptAction: mocks.restart }));
vi.mock("@/actions/crm", () => ({ recordCrmFieldAction: mocks.crm }));
const journey = buildJourney({ currentLevel: 4, phase: "simulation" });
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
    expect(result.current.session.feedback).not.toBe("");
    expect(result.current.pending).toBe(false);
  });
  it.each(["rejected", "offline"])("preserves the attempt when restart is %s", async (mode) => {
    if (mode === "offline") mocks.restart.mockRejectedValueOnce(new Error("offline"));
    else mocks.restart.mockResolvedValueOnce({ ok: false });
    const result = controller(); await act(() => result.current.restart());
    expect(result.current.session.attempt.id).toBe(buildAttempt().id);
    expect(result.current.session.feedback).not.toBe("");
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
