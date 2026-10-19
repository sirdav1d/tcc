import type { TurnRequest } from "@/types/simulation";

export function sendSimulationTurn(input: TurnRequest, signal: AbortSignal): Promise<Response> {
  return fetch("/api/simulations/message", { method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ sessionId: input.sessionId, requestId: input.requestId, expectedStateVersion: input.expectedStateVersion, message: input.message }) });
}
