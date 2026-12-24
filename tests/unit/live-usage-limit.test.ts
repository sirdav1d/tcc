import { describe, expect, it } from "vitest";
import { isRetryableUsageLimit } from "./support/live-usage";

const GROQ_DAILY = "Rate limit reached for model `openai/gpt-oss-20b` on requests per day (RPD): Limit 100, Used 100.";
const OPENROUTER_DAILY = "Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day";

describe("live usage limits", () => {
  it.each([
    ["Groq diário", { status: 429, body: GROQ_DAILY, message: "Lead AI unavailable" }],
    ["OpenRouter diário", { status: 429, body: OPENROUTER_DAILY, message: "Lead AI unavailable" }],
    ["texto 'per day' no corpo", { status: 429, body: "Limit 100 per day", message: "Lead AI unavailable" }],
  ])("não repete o 429 de limite diário (%s)", (_name, error) => {
    expect(isRetryableUsageLimit(error)).toBe(false);
  });

  it("repete o 429 de limite por minuto", () => {
    expect(isRetryableUsageLimit({ status: 429, body: "Rate limit reached on tokens per minute (TPM)", message: "Lead AI unavailable" })).toBe(true);
  });

  it("repete o timeout, sem status HTTP", () => {
    expect(isRetryableUsageLimit({ message: "The operation timed out" })).toBe(true);
  });

  it("não repete erro que não é de uso", () => {
    expect(isRetryableUsageLimit({ status: 400, body: "json_validate_failed", message: "Lead AI unavailable" })).toBe(false);
  });
});
