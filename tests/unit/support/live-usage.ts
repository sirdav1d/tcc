import { afterEach, expect, vi } from "vitest";

// Providers answer 429 for a minute limit (worth a retry) and for a daily quota (not worth one: it resets later).
const DAILY_LIMIT = /requests per day|\bRPD\b|free-models-per-day|per day/i;

export function isRetryableUsageLimit(error: { status?: number; body?: string; message: string }): boolean {
  if (DAILY_LIMIT.test(error.body ?? "")) return false;
  return error.status === 429 || /timeout|timed out|abort/i.test(error.message);
}

// Shared by the live suites, which stay skipped unless their RUN_* flag is set.
export const PROVIDER_KEYS = { nvidia: "NVIDIA_API_KEY", groq: "GROQ_API_KEY", openrouter: "OPENROUTER_API_KEY", cloudflare: "CLOUDFLARE_API_KEY" };
type LiveProvider = keyof typeof PROVIDER_KEYS;
export const CALLS_PER_CASE = Number(process.env.LIVE_CALLS_PER_CASE ?? 2);
// Groq counts tokens per minute, and each lead reply sends about 1,400.
const PAUSE_MS = { nvidia: 2_500, groq: 13_000, openrouter: 2_500, cloudflare: 1_000 };

export function pause(provider: LiveProvider) {
  return new Promise((resolve) => setTimeout(resolve, PAUSE_MS[provider]));
}

afterEach(() => vi.unstubAllEnvs());

// Only the chosen provider keeps its key, and live mode is forced on for the test.
export function useOnlyProvider(provider: LiveProvider) {
  expect(process.env[PROVIDER_KEYS[provider]]).toBeTruthy();
  vi.stubEnv("AI_LIVE_MODE", "true");
  for (const [name, key] of Object.entries(PROVIDER_KEYS)) if (name !== provider) vi.stubEnv(key, "");
}
