import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAiMaxOutputTokens,
  getLiveAiModels,
  getPrimaryAiModelName,
  hasLiveAiCredentials,
} from "@/lib/ai/model";

const liveModelNames = () => getLiveAiModels().map((candidate) => candidate.name);

describe("live AI model selection", () => {
  beforeEach(() => {
    vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("NVIDIA_MODEL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("selects only the free OpenRouter fallback when the primary provider is absent", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", "nvidia/nemotron-3-super-120b-a12b:free");

    expect(liveModelNames()).toEqual([
      "openrouter/nvidia/nemotron-3-super-120b-a12b:free",
    ]);
    expect(getPrimaryAiModelName()).toBe("openrouter/nvidia/nemotron-3-super-120b-a12b:free");
    expect(hasLiveAiCredentials()).toBe(true);
  });

  it("skips an incompatible Groq model and retains the compatible free fallback", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "llama-3.3-70b-versatile");
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", "nvidia/nemotron-3-super-120b-a12b:free");

    expect(liveModelNames()).toEqual([
      "openrouter/nvidia/nemotron-3-super-120b-a12b:free",
    ]);
  });

  it("uses deterministic fallback when all provider credentials are absent", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");

    expect(getLiveAiModels()).toEqual([]);
    expect(getPrimaryAiModelName()).toBe("deterministic-fallback");
    expect(hasLiveAiCredentials()).toBe(false);
  });

  it("keeps OpenRouter before Groq and validates the maximum structured output size", () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", "nvidia/nemotron-3-super-120b-a12b:free");
    vi.stubEnv("AI_MAX_OUTPUT_TOKENS", "1200");

    expect(liveModelNames()).toEqual([
      "openrouter/nvidia/nemotron-3-super-120b-a12b:free",
      "groq/openai/gpt-oss-20b",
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

    expect(liveModelNames()).toEqual([
      "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
      "openrouter/nvidia/nemotron-3-super-120b-a12b:free",
      "groq/openai/gpt-oss-20b",
    ]);
  });

  it("selects NVIDIA first and preserves its configured model ID", () => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
    vi.stubEnv("NVIDIA_MODEL", "nvidia/custom-model");
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", "nvidia/nemotron-3-super-120b-a12b:free");
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");

    expect(liveModelNames()).toEqual([
      "nvidia/nvidia/custom-model",
      "openrouter/nvidia/nemotron-3-super-120b-a12b:free",
      "groq/openai/gpt-oss-20b",
    ]);
    expect(getPrimaryAiModelName()).toBe("nvidia/nvidia/custom-model");
    expect(getLiveAiModels()[0].model.modelId).toBe("nvidia/custom-model");
  });
});
