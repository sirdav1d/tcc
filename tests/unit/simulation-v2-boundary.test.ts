import { afterEach, expect, it, vi } from "vitest";
import { getLiveAiModels } from "@/lib/ai/model";
import { POST } from "@/app/api/simulations/message/route";
afterEach(() => vi.unstubAllEnvs());
it("never admits a paid OpenRouter candidate", () => {
  vi.stubEnv("NVIDIA_API_KEY", "");
  vi.stubEnv("GROQ_API_KEY", ""); vi.stubEnv("OPENROUTER_API_KEY", "synthetic");
  vi.stubEnv("OPENROUTER_MODEL", "vendor/paid");
  const names = getLiveAiModels().map(({ name }) => name);
  expect(names).not.toContain("openrouter/vendor/paid");
  expect(names.every((name) => name.endsWith(":free"))).toBe(true);
});
it("rejects client authority even with a valid v2 request", async () => {
  const response = await POST(new Request("https://app.test/api/simulations/message", { method: "POST", body: JSON.stringify({
    sessionId: crypto.randomUUID(), requestId: crypto.randomUUID(), expectedStateVersion: 0,
    message: "Como funciona?", currentPatience: 100,
  }) }));
  expect(response.status).toBe(400);
});
