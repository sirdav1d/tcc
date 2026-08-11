export function createSimulationMessageRequest(body: Record<string, unknown>) {
  return new Request("https://app.test/api/simulations/message", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
