import { afterEach, describe, expect, it, vi } from "vitest";
import { tenantConfigPayload } from "./support/tenant-config";

const liveConfig = {
  ...tenantConfigPayload,
  idealCustomerProfile: "Empresas B2B com uma operação comercial madura",
};

afterEach(() => {
  vi.doUnmock("ai");
  vi.doUnmock("@/lib/ai/model");
  vi.resetModules();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("extractTenantConfigFromText", () => {
  it("uses the deterministic heuristic when live AI is disabled", async () => {
    vi.stubEnv("AI_LIVE_MODE", "false");
    const mocks = mockOnboardingAi({ credentials: false });
    const { extractTenantConfigFromText } = await import("@/lib/ai/onboarding");

    await expect(
      extractTenantConfigFromText("SaaS com SPIN e contrato médio de 42000 para times de SDR")
    ).resolves.toMatchObject({
      salesFramework: "SPIN Selling",
      averageTicket: 42000,
      market: "SaaS B2B",
    });
    expect(mocks.generateText).not.toHaveBeenCalled();
  });

  it("uses the heuristic when live mode has no credentials", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const mocks = mockOnboardingAi({ credentials: false });
    const { extractTenantConfigFromText } = await import("@/lib/ai/onboarding");

    await expect(extractTenantConfigFromText("Vendas consultivas")).resolves.toMatchObject({
      salesFramework: "BANT consultivo",
      averageTicket: 25000,
      market: "Vendas consultivas B2B",
    });
    expect(mocks.generateText).not.toHaveBeenCalled();
  });

  it("returns the first successful structured live extraction", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const mocks = mockOnboardingAi({
      credentials: true,
      candidates: [{ name: "groq/test", model: "groq-model" }],
      results: [{ output: liveConfig }],
    });
    const { extractTenantConfigFromText } = await import("@/lib/ai/onboarding");

    await expect(extractTenantConfigFromText("Descrição comercial")).resolves.toEqual(liveConfig);
    expect(mocks.generateText).toHaveBeenCalledWith(
      expect.objectContaining({ model: "groq-model", maxOutputTokens: 777 })
    );
    expect(mocks.outputObject).toHaveBeenCalledTimes(1);
  });

  it("tries later providers and falls back only after every live extraction fails", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const mocks = mockOnboardingAi({
      credentials: true,
      candidates: [
        { name: "nvidia/test", model: "nvidia-model" },
        { name: "openrouter/test", model: "openrouter-model" },
        { name: "groq/test", model: "groq-model" },
      ],
      results: [new Error("NVIDIA unavailable"), new Error("OpenRouter unavailable"), { output: liveConfig }],
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { extractTenantConfigFromText } = await import("@/lib/ai/onboarding");

    await expect(extractTenantConfigFromText("Descrição SaaS")).resolves.toEqual(liveConfig);
    expect(mocks.generateText.mock.calls).toHaveLength(3);
    expect(mocks.generateText).toHaveBeenNthCalledWith(3, expect.objectContaining({ model: "groq-model" }));
    expect(errorSpy).toHaveBeenCalledWith(
      "AI onboarding extraction failed with nvidia/test; trying fallback.",
      expect.any(Error)
    );
  });
});

function mockOnboardingAi({
  credentials,
  candidates = [],
  results = [],
}: {
  credentials: boolean;
  candidates?: Array<{ name: string; model: string }>;
  results?: Array<Error | { output: typeof liveConfig }>;
}) {
  const outputObject = vi.fn(() => "schema");
  const generateText = vi.fn(async () => {
    const result = results.shift();
    if (result instanceof Error) throw result;
    return result;
  });

  vi.doMock("ai", () => ({ generateText, Output: { object: outputObject } }));
  vi.doMock("@/lib/ai/model", () => ({
    getAiMaxOutputTokens: vi.fn(() => 777),
    getLiveAiModels: vi.fn(() => candidates),
    hasLiveAiCredentials: vi.fn(() => credentials),
  }));

  return { generateText, outputObject };
}
