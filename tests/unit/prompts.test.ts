import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_OPENROUTER_MODEL } from "@/constants/ai";
import {
  getAiMaxOutputTokens,
  getLiveAiModels,
  getPrimaryAiModelName,
  hasLiveAiCredentials,
} from "@/lib/ai/model";

describe("live AI model selection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("selects only the free OpenRouter fallback when the primary provider is absent", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    stubOpenRouterFallback();

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "openrouter/openai/gpt-oss-20b:free",
    ]);
    expect(getPrimaryAiModelName()).toBe("openrouter/openai/gpt-oss-20b:free");
    expect(hasLiveAiCredentials()).toBe(true);
  });

  it("skips an incompatible primary model and retains the compatible free fallback", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "llama-3.3-70b-versatile");
    stubOpenRouterFallback();

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "openrouter/openai/gpt-oss-20b:free",
    ]);
  });

  it("uses deterministic fallback when both provider credentials are absent", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");

    expect(getLiveAiModels()).toEqual([]);
    expect(getPrimaryAiModelName()).toBe("deterministic-fallback");
    expect(hasLiveAiCredentials()).toBe(false);
  });

  it("keeps Groq first and validates the maximum structured output size", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");
    stubOpenRouterFallback();
    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "1200");

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "groq/openai/gpt-oss-20b",
      "openrouter/openai/gpt-oss-20b:free",
    ]);
    expect(getAiMaxOutputTokens()).toBe(1200);

    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "0");
    expect(getAiMaxOutputTokens()).toBe(900);
    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "invalid");
    expect(getAiMaxOutputTokens()).toBe(900);
  });

  it("uses provider defaults when optional model names are absent", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("GROQ_MODEL", undefined);
    vi.stubEnv("OPENROUTER_MODEL", undefined);

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "groq/openai/gpt-oss-20b",
      `openrouter/${DEFAULT_OPENROUTER_MODEL}`,
    ]);
  });
});

it("keeps the previous confirmed question for a short reply and only includes revealed summary", async () => {
 const {buildSimulationUserPrompt}=await import("@/helpers/ai/prompts");
 const {buildSimulationEvaluation}=await import("./support/simulation");
 const prompt=buildSimulationUserPrompt({message:"Sim, dez.",deterministicEvaluation:buildSimulationEvaluation(),
 confirmedHistory:[{role:"assistant",content:"Quantas pessoas trabalham na equipe?"}],revealedSummary:JSON.stringify({teamSize:10})});
 expect(prompt).toContain("Quantas pessoas trabalham na equipe?");expect(prompt).toContain("Sim, dez.");expect(prompt).toContain('"teamSize":10');
});

function stubOpenRouterFallback() {
  vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
  vi.stubEnv("OPENROUTER_MODEL", "openai/gpt-oss-20b:free");
}
