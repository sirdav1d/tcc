import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSdrActor } from "./support/actors";
import { buildAttempt } from "./support/attempt";
import { readSseEvents } from "./support/sse";

const sessionId = "11111111-1111-4111-8111-111111111111";

describe("simulation opening route", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/actions/simulation-opening");
    vi.doUnmock("next/server");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("rejects an invalid payload before authenticating", async () => {
    const mocks = mockOpeningRoute();
    const { POST } = await import("@/app/api/simulations/opening/route");
    const response = await POST(openingRequest({}));
    expect(response.status).toBe(400);
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
  });

  it("returns the known authentication response", async () => {
    mockOpeningRoute({ requireRouteActor: vi.fn().mockRejectedValue(new Error("unauthenticated")),
      authRouteErrorResponse: vi.fn().mockReturnValue(new Response(null, { status: 401 })) });
    const { POST } = await import("@/app/api/simulations/opening/route");
    expect((await POST(openingRequest({ sessionId }))).status).toBe(401);
  });

  it("streams the lead, the opening text and the opened attempt, and keeps the generation alive with after()", async () => {
    const attempt = buildAttempt({ levelId: 1, stateVersion: 1 });
    const { after } = mockOpeningRoute({ openSimulationConversation: vi.fn(async (_input, events) => {
      events.onLead({ name: "Carla Dias" }); await events.onPartial({ leadReplyText: "Oi" });
      return { attempt, openingText: "Oi, vocês montam PC?" };
    }) });
    const { response, events } = await postOpening({ sessionId });
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(events.map((event) => event.event)).toEqual(["lead", "token", "token", "opened"]);
    expect(events[0]?.data).toEqual({ name: "Carla Dias" });
    expect(events.at(-1)?.data).toEqual({ attempt });
    expect(after).toHaveBeenCalledOnce();
  });

  it("replaces streamed partial text when the committed opening differs", async () => {
    mockOpeningRoute({ openSimulationConversation: vi.fn(async (_input, events) => {
      await events.onPartial({ leadReplyText: "Oi, eu qu" });
      return { attempt: buildAttempt({ levelId: 1 }), openingText: "Oi, tudo bem? Quero saber mais." };
    }) });
    const { events } = await postOpening({ sessionId });
    const names = events.map((event) => event.event);
    expect(names).toContain("replace");
    expect(names.indexOf("replace")).toBeLessThan(names.indexOf("opened"));
  });

  it("emits the conflict with its attempt as an SSE error", async () => {
    const attempt = buildAttempt();
    // The route loads a fresh module graph after resetModules, so the conflict class must come from that same graph.
    const { SimulationStateConflict } = await import("@/lib/supabase/simulation-store");
    mockOpeningRoute({ openSimulationConversation: vi.fn().mockRejectedValue(new SimulationStateConflict(attempt)) });
    const { events } = await postOpening({ sessionId });
    expect(events.at(-1)?.event).toBe("error");
    expect(events.at(-1)?.data).toMatchObject({ code: "state-conflict", attempt });
  });
});

function openingRequest(body: unknown) {
  return new Request("https://app.test/api/simulations/opening", { method: "POST", body: JSON.stringify(body) });
}

function mockOpeningRoute({
  requireRouteActor = vi.fn().mockResolvedValue(buildSdrActor()),
  authRouteErrorResponse = vi.fn(() => null),
  openSimulationConversation = vi.fn(),
  after = vi.fn(),
}: Record<string, ReturnType<typeof vi.fn>> = {}) {
  vi.doMock("@/lib/auth/route-guard", () => ({ requireRouteActor, authRouteErrorResponse }));
  vi.doMock("@/actions/simulation-opening", () => ({ openSimulationConversation }));
  vi.doMock("next/server", async (importOriginal) => ({ ...await importOriginal<typeof import("next/server")>(), after }));
  return { requireRouteActor, authRouteErrorResponse, openSimulationConversation, after };
}

async function postOpening(body: unknown) {
  const { POST } = await import("@/app/api/simulations/opening/route");
  const response = await POST(openingRequest(body));
  return { response, events: await readSseEvents(response) };
}
