import { afterEach, describe, expect, it, vi } from "vitest";
import { sendSimulationTurn } from "@/lib/simulation/http-client";

afterEach(() => vi.unstubAllGlobals());

function sentBody(fetchMock: ReturnType<typeof vi.fn>) {
  return JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
}

describe("simulation turn client", () => {
  it("forwards the diagnosis kind to the message route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(""));
    vi.stubGlobal("fetch", fetchMock);
    await sendSimulationTurn({ sessionId: "s", requestId: "r", expectedStateVersion: 3, message: "Texto", kind: "diagnosis" }, new AbortController().signal);
    expect(sentBody(fetchMock)).toEqual({ sessionId: "s", requestId: "r", expectedStateVersion: 3, message: "Texto", kind: "diagnosis" });
  });

  it("sends an ordinary message as a message turn", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(""));
    vi.stubGlobal("fetch", fetchMock);
    await sendSimulationTurn({ sessionId: "s", requestId: "r", expectedStateVersion: 0, message: "Oi" }, new AbortController().signal);
    expect(sentBody(fetchMock)).toMatchObject({ kind: "message" });
  });
});
