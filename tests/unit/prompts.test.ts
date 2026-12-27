import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_NVIDIA_MODEL, DEFAULT_OPENROUTER_MODEL, OPENROUTER_FALLBACK_MODELS } from "@/constants/ai";
import {
  getAiMaxOutputTokens,
  getLiveAiModels,
  getPrimaryAiModelName,
  hasLiveAiCredentials,
} from "@/lib/ai/model";

describe("live AI model selection", () => {
  const freeReserves = [DEFAULT_OPENROUTER_MODEL, ...OPENROUTER_FALLBACK_MODELS].map((model) => `openrouter/${model}`);
  beforeEach(() => vi.stubEnv("NVIDIA_API_KEY", ""));
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prioritizes the configured NVIDIA model and retains both fallback providers", () => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
    vi.stubEnv("NVIDIA_MODEL", "nvidia/nemotron-3-ultra-550b-a55b");
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");
    stubOpenRouterFallback();
    expect(getLiveAiModels().map(({ name }) => name)).toEqual([
      "nvidia/nemotron-3-ultra-550b-a55b",
      "groq/qwen/qwen3.8-27b",
      "groq/openai/gpt-oss-20b",
      "groq/openai/gpt-oss-120b",
      "nvidia/qwen/qwen4-35b-a3b",
      "openrouter/openai/gpt-oss-20b:free",
      ...freeReserves,
    ]);
    expect(getPrimaryAiModelName()).toBe("nvidia/nemotron-3-ultra-550b-a55b");
    expect(hasLiveAiCredentials()).toBe(true);
  });

  it("selects only the free OpenRouter fallbacks when the primary provider is absent", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    stubOpenRouterFallback();

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "openrouter/openai/gpt-oss-20b:free",
      ...freeReserves,
    ]);
    expect(getPrimaryAiModelName()).toBe("openrouter/openai/gpt-oss-20b:free");
    expect(hasLiveAiCredentials()).toBe(true);
  });

  it("skips an incompatible primary model and retains the compatible reserves", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "llama-3.3-70b-versatile");
    stubOpenRouterFallback();

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "groq/qwen/qwen3.8-27b",
      "groq/openai/gpt-oss-120b",
      "openrouter/openai/gpt-oss-20b:free",
      ...freeReserves,
    ]);
  });

  it("uses deterministic fallback when both provider credentials are absent", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");

    expect(getLiveAiModels()).toEqual([]);
    expect(getPrimaryAiModelName()).toBe("deterministic-fallback");
    expect(hasLiveAiCredentials()).toBe(false);
  });

  it("uses Groq when NVIDIA is absent and validates the maximum structured output size", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");
    stubOpenRouterFallback();
    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "1200");

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      "groq/qwen/qwen3.8-27b",
      "groq/openai/gpt-oss-20b",
      "groq/openai/gpt-oss-120b",
      "openrouter/openai/gpt-oss-20b:free",
      ...freeReserves,
    ]);
    expect(getAiMaxOutputTokens()).toBe(1200);

    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "0");
    expect(getAiMaxOutputTokens()).toBe(900);
    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "invalid");
    expect(getAiMaxOutputTokens()).toBe(900);
  });

  it("uses provider defaults when optional model names are absent", () => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("GROQ_MODEL", undefined);
    vi.stubEnv("OPENROUTER_MODEL", undefined);
    vi.stubEnv("NVIDIA_MODEL", undefined);

    expect(getLiveAiModels().map((candidate) => candidate.name)).toEqual([
      DEFAULT_NVIDIA_MODEL,
      "groq/qwen/qwen3.8-27b",
      "groq/openai/gpt-oss-20b",
      "groq/openai/gpt-oss-120b",
      "nvidia/qwen/qwen4-35b-a3b",
      ...freeReserves,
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

it("sends the authoritative evaluation context without any patience state", async () => {
  const { buildSimulationUserPrompt } = await import("@/helpers/ai/prompts");
  const { buildSimulationEvaluation } = await import("./support/simulation");
  const prompt = buildSimulationUserPrompt({
    message: "Qual impacto isso gera hoje?",
    deterministicEvaluation: buildSimulationEvaluation({ gameOver: true }),
  });
  const contextLine = prompt.split("\n").find((line) => line.startsWith("{") && line.includes('"techniqueIdentified"'));
  const context = JSON.parse(contextLine ?? "{}");

  expect(context).toMatchObject({ techniqueIdentified: "investigacao_de_dor", gameOver: true });
  expect(context).not.toHaveProperty("patienceDelta");
  expect(context).not.toHaveProperty("currentPatience");
});

function stubOpenRouterFallback() {
  vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
  vi.stubEnv("OPENROUTER_MODEL", "openai/gpt-oss-20b:free");
}
