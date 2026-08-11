import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSseBlock } from "@/helpers/sse";

const sessionId = "11111111-1111-4111-8111-111111111111";

describe("simulation message route", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.doUnmock("@/lib/simulation/run-turn");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("emits error without final and closes the SSE stream when the atomic commit fails", async () => {
    const prepared = {
      kind: "ready" as const,
      actor: { demoMode: false },
      startedAt: 0,
    };
    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor: vi.fn().mockResolvedValue({ demoMode: false }),
      authRouteErrorResponse: vi.fn(() => null),
    }));
    vi.doMock("@/lib/simulation/run-turn", () => ({
      prepareSimulationTurn: vi.fn().mockResolvedValue(prepared),
      runSimulationTurn: vi.fn().mockResolvedValue({
        kind: "error",
        error: "Falha no commit atômico.",
      }),
    }));
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          message: "Qual impacto isso causa hoje?",
        }),
      })
    );
    const body = await response.text();
    const events = body
      .trim()
      .split("\n\n")
      .map(parseSseBlock)
      .filter((event) => event !== null);

    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    expect(events.map((event) => event.event)).toEqual(["meta", "error"]);
    expect(events.at(-1)?.data).toEqual({ error: "Falha no commit atômico." });
    expect(events.some((event) => event.event === "final")).toBe(false);
  });
});
