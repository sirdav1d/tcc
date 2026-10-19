import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { buildJourney } from "./support/simulation";
import { parseSseBlock } from "@/helpers/sse";
import { buildSdrActor } from "./support/actors";
import { createSimulationMessageRequest } from "./support/requests";

const sessionId = "11111111-1111-4111-8111-111111111111";

describe("simulation message route", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/actions/simulation-turn");
    vi.doUnmock("@/lib/supabase/admin-client");
    vi.doUnmock("@/lib/supabase/clients");
    vi.doUnmock("@/lib/supabase/read-store");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("rejects an invalid payload before authenticating", async () => {
    const mocks = mockSimulationMessageRoute();
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify({ sessionId }),
      })
    );

    expect(response.status).toBe(400);
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
  });

  it("returns the known authentication response", async () => {
    const authResponse = new Response(JSON.stringify({ code: "unauthenticated" }), { status: 401 });
    mockSimulationMessageRoute({
      requireRouteActor: vi.fn().mockRejectedValue(new Error("unauthenticated")),
      authRouteErrorResponse: vi.fn().mockReturnValue(authResponse),
    });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(createSimulationMessageRequest(validInput()));

    expect(response.status).toBe(401);
  });

  it("rejects ownership through real preparation and adapter before opening an SSE stream", async () => {
    mockSimulationMessageRoute();
    vi.doUnmock("@/actions/simulation-turn");
    const actor = buildSdrActor();
    const rpc = vi.fn().mockResolvedValueOnce({
      data: buildJourney({ currentLevel: 1, phase: "simulation" }, actor.user.id), error: null,
    }).mockResolvedValueOnce({ error: { message: "Invalid session" } });
    const from = vi.fn();
    vi.doMock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc, from }) }));
    vi.doMock("@/lib/supabase/clients", () => ({ hasSupabasePublicEnv: () => true }));
    vi.doMock("@/lib/supabase/read-store", () => ({
      getOrCreateUserJourney: async () => buildJourney({ currentLevel: 1, phase: "simulation" }, actor.user.id),
      getTenantConfig: async () => demoTenantConfig,
    }));
    const { POST } = await import("@/app/api/simulations/message/route");
    const response = await POST(createSimulationMessageRequest(validInput()));
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).not.toContain("text/event-stream");
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenNthCalledWith(1, "read_journey_v2", {
      p_user_id: actor.user.id, p_tenant_id: actor.tenant.id,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "reserve_simulation_turn", expect.objectContaining({
      p_session_id: sessionId, p_user_id: actor.user.id, p_tenant_id: actor.tenant.id,
    }));
    expect(from).not.toHaveBeenCalled();
  });

  it("turns an unknown preparation failure into a safe HTTP error", async () => {
    const prepareSimulationTurn = vi.fn().mockRejectedValue(new Error("provider unavailable"));
    const mocks = mockSimulationMessageRoute({
      requireRouteActor: vi.fn().mockResolvedValue(buildSdrActor()),
      prepareSimulationTurn,
      authRouteErrorResponse: vi.fn(() => null),
    });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(createSimulationMessageRequest(validInput()));

    expect(response.status).toBe(500);
    expect(mocks.requireRouteActor).toHaveBeenCalledWith("sdr");
    expect(prepareSimulationTurn).toHaveBeenCalledOnce();
  });

  it("cancels an aborted request before authenticating or running a turn", async () => {
    const mocks = mockSimulationMessageRoute();
    const { POST } = await import("@/app/api/simulations/message/route");
    const controller = new AbortController();
    controller.abort();

    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify(validInput()),
        signal: controller.signal,
      })
    );

    expect(response.status).toBe(499);
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
    expect(mocks.prepareSimulationTurn).not.toHaveBeenCalled();
    expect(mocks.runSimulationTurn).not.toHaveBeenCalled();
  });

  it("stops an active stream before it can persist after the client disconnects", async () => {
    const controller = new AbortController();
    let persisted = false;
    let cancellationObserved = false;
    const runSimulationTurn = vi.fn(
      async (_prepared, _dependencies, _onPartial, abortSignal?: AbortSignal) => {
        if (!abortSignal) {
          persisted = true;
          return { kind: "error", error: "stream continued" };
        }

        await new Promise<void>((_resolve, reject) => {
          abortSignal.addEventListener(
            "abort",
            () => {
              cancellationObserved = true;
              reject(new DOMException("aborted", "AbortError"));
            },
            { once: true }
          );
        });
        persisted = true;
        return { kind: "error", error: "stream continued" };
      }
    );
    mockSimulationMessageRoute({ runSimulationTurn });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify(validInput()),
        signal: controller.signal,
      })
    );
    const reader = response.body?.getReader();
    const firstChunk = await reader?.read();

    controller.abort();
    await reader?.read();

    expect(firstChunk?.value).toBeDefined();
    expect(cancellationObserved).toBe(true);
    expect(persisted).toBe(false);
  });

  it("streams typed meta, token and final events after persisting a turn", async () => {
    const journey = { id: "journey-1", currentLevel: 2, phase: "simulation" };
    const mocks = mockSimulationMessageRoute({
      runSimulationTurn: vi.fn().mockImplementation(async (_prepared, _dependencies, onPartial) => {
        onPartial({ leadReplyText: "A resposta" });
        return {
          kind: "committed",
          result: { evaluation: { leadReplyText: "A resposta final", ttfbMs: 0 }, journey },
        };
      }),
    });
    const { response, events } = await postValidSimulationMessage();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(events.map((event) => event.event)).toEqual(["meta", "token", "token", "final"]);
    expect(events[0]?.data).toMatchObject({ preparationMs: expect.any(Number), mode: "live" });
    expect(events[1]?.data).toEqual({ text: "A resposta" });
    expect(events[2]?.data).toEqual({ text: " final" });
    expect(events[3]?.data).toMatchObject({
      evaluation: expect.objectContaining({ leadReplyText: "A resposta final", ttfbMs: 0 }),
      journey,
    });
    expect(mocks.runSimulationTurn).toHaveBeenCalledOnce();
  });

  it.each(["commit failed", "stream failure"])("emits error without final and closes the SSE stream after %s", async (message) => {
    const mocks = mockSimulationMessageRoute({
      runSimulationTurn: vi.fn().mockRejectedValue(new Error(message)),
    });
    const { response, events } = await postValidSimulationMessage();

    expect(response.status).toBe(200);
    expect(events.map((event) => event.event)).toEqual(["meta", "error"]);
    expect(events.at(-1)?.data).toMatchObject({ error: expect.any(String) });
    expect(events.some((event) => event.event === "final")).toBe(false);
    expect(mocks.runSimulationTurn).toHaveBeenCalledOnce();
  });

});

function validInput() {
  return { sessionId, requestId: "22222222-2222-4222-8222-222222222222", expectedStateVersion: 0, message: "Qual impacto isso causa hoje?" };
}

function mockSimulationMessageRoute({
  requireRouteActor = vi.fn().mockResolvedValue(buildSdrActor()),
  authRouteErrorResponse = vi.fn(() => null),
  prepareSimulationTurn = vi.fn().mockResolvedValue({
    kind: "ready",
    actor: buildSdrActor(),
    startedAt: 0,
  }),
  runSimulationTurn = vi.fn().mockRejectedValue(new Error("commit failed")),
}: {
  requireRouteActor?: ReturnType<typeof vi.fn>;
  authRouteErrorResponse?: ReturnType<typeof vi.fn>;
  prepareSimulationTurn?: ReturnType<typeof vi.fn>;
  runSimulationTurn?: ReturnType<typeof vi.fn>;
} = {}) {
  vi.doMock("@/lib/auth/route-guard", () => ({ requireRouteActor, authRouteErrorResponse }));
  vi.doMock("@/actions/simulation-turn", () => ({ prepareSimulationTurn, runSimulationTurn }));

  return { requireRouteActor, authRouteErrorResponse, prepareSimulationTurn, runSimulationTurn };
}

async function readSseEvents(response: Response) {
  const body = await response.text();
  return body
    .trim()
    .split("\n\n")
    .map(parseSseBlock)
    .filter((event) => event !== null);
}

async function postValidSimulationMessage() {
  const { POST } = await import("@/app/api/simulations/message/route");
  const response = await POST(createSimulationMessageRequest(validInput()));
  return { response, events: await readSseEvents(response) };
}
