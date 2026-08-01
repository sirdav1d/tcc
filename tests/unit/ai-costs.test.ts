import { afterEach, describe, expect, it, vi } from "vitest";
import {
  estimateAiCostUsd,
  getAiCostEnvKeyPrefix,
} from "@/helpers/ai/costs";

describe("AI cost estimation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("estimates cost from provider/model token rates when configured", () => {
    const prefix = getAiCostEnvKeyPrefix("groq/openai/gpt-oss-20b");
    vi.stubEnv(`${prefix}_INPUT_USD_PER_1M`, "0.59");
    vi.stubEnv(`${prefix}_OUTPUT_USD_PER_1M`, "0.79");

    const cost = estimateAiCostUsd({
      model: "groq/openai/gpt-oss-20b",
      promptTokens: 100_000,
      completionTokens: 50_000,
    });

    expect(cost).toBe(0.0985);
  });

  it("treats OpenRouter free models as zero cost unless rates are configured", () => {
    expect(
      estimateAiCostUsd({
        model: "openrouter/openai/gpt-oss-20b:free",
        promptTokens: 1000,
        completionTokens: 500,
      })
    ).toBe(0);
  });

  it("returns zero when token rates are absent", () => {
    expect(
      estimateAiCostUsd({
        model: "groq/unknown",
      })
    ).toBe(0);
  });
});
