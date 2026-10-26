import { afterEach, expect, it, vi } from "vitest";
import { getLiveAiModels } from "../../src/lib/ai/model";
afterEach(() => vi.unstubAllEnvs());
it.each(["https://api.example.com", "http://127.0.0.1.example.com", "http://user:pass@127.0.0.1:3301", "http://localhost:3301"])('rejects unsafe provider endpoint %s', (url) => {
 vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("AI_PROVIDER_BASE_URL", url);
 expect(() => getLiveAiModels()).toThrow();
});
it("prohibits custom endpoints in production", () => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("AI_PROVIDER_BASE_URL", "http://127.0.0.1:3301/v1"); expect(() => getLiveAiModels()).toThrow(); });
it("uses exactly one local synthetic provider without fallback to real keys", () => { vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("AI_PROVIDER_BASE_URL", "http://127.0.0.1:3301/v1"); vi.stubEnv("NVIDIA_API_KEY", "real"); vi.stubEnv("GROQ_API_KEY", "real"); vi.stubEnv("OPENROUTER_API_KEY", "real"); expect(getLiveAiModels().map(item => item.name)).toEqual(["groq/synthetic"]); });
