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

  it("normalizes the model identifier used by rate environment variables", () => {
    expect(getAiCostEnvKeyPrefix(" openrouter/openai.gpt-oss-20b:free ")).toBe(
      "AI_COST_OPENROUTER_OPENAI_GPT_OSS_20B_FREE"
    );
  });

  it.each([
    { promptTokens: -1, completionTokens: 10 },
    { promptTokens: Number.POSITIVE_INFINITY, completionTokens: 10 },
    { promptTokens: 10, completionTokens: Number.NaN },
  ])("does not price invalid token counts: %o", ({ promptTokens, completionTokens }) => {
    const prefix = getAiCostEnvKeyPrefix("groq/test-model");
    vi.stubEnv(`${prefix}_INPUT_USD_PER_1M`, "1");
    vi.stubEnv(`${prefix}_OUTPUT_USD_PER_1M`, "2");

    expect(estimateAiCostUsd({ model: "groq/test-model", promptTokens, completionTokens })).toBe(0);
  });

  it("ignores negative and non-numeric rates and rounds fractional token counts", () => {
    const prefix = getAiCostEnvKeyPrefix("groq/test-model");
    vi.stubEnv(`${prefix}_INPUT_USD_PER_1M`, "1");
    vi.stubEnv(`${prefix}_OUTPUT_USD_PER_1M`, "2");

    expect(
      estimateAiCostUsd({
        model: "groq/test-model",
        promptTokens: 1_000.4,
        completionTokens: 500.6,
      })
    ).toBe(0.002002);

    vi.stubEnv(`${prefix}_INPUT_USD_PER_1M`, "-1");
    vi.stubEnv(`${prefix}_OUTPUT_USD_PER_1M`, "not-a-number");
    expect(
      estimateAiCostUsd({ model: "groq/test-model", promptTokens: 1_000, completionTokens: 500 })
    ).toBe(0);
  });
});
