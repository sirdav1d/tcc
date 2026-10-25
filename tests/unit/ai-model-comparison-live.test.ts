import { mkdir, writeFile } from "node:fs/promises";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { simulateLeadResponse } from "@/lib/ai/simulator";
import { comparisonScenarios, createComparisonInput } from "./support/ai-model-comparison";

const enabled = process.env.RUN_AI_MODEL_COMPARISON === "true";
const providerNames = ["groq", "openrouter"] as const;
const providers = {
  groq: { key: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL },
  openrouter: { key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL },
};
const samples: Record<string, unknown>[] = [];
const startedAt = new Date().toISOString();
const cases = [1, 2].flatMap((round) => comparisonScenarios.flatMap((scenario, index) => {
  const order = (round + index) % 2 ? providerNames : [...providerNames].reverse();
  return order.map((provider) => ({ round, scenario, provider, label: scenario.id }));
}));

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  if (!enabled) return;
  const directory = "test-results/ai-model-comparison";
  const path = `${directory}/${startedAt.replaceAll(/[:.]/g, "-")}.json`;
  await mkdir(directory, { recursive: true });
  await writeFile(path, JSON.stringify({
    startedAt,
    completedAt: new Date().toISOString(),
    methodology: "Same production simulator, fixed fictional personas, alternating providers, two repetitions, no database writes. Time to first nonempty lead text is not HTTP TTFB. No semantic score is inferred from contract assertions.",
    scenarios: comparisonScenarios,
    samples,
  }, null, 2));
  console.info(`Comparison evidence: ${path}`);
});

describe.skipIf(!enabled)("live model comparison (opt-in; consumes provider quota)", () => {
  it.each(cases)("round $round / $label / $provider", async ({ round, scenario, provider }) => {
    expect(providers[provider].key, `${provider} key must be configured`).toBeTruthy();
    expect(providers[provider].model, `${provider} model must be explicit`).toBeTruthy();
    vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", provider === "groq" ? providers.groq.key! : "");
    vi.stubEnv("OPENROUTER_API_KEY", provider === "openrouter" ? providers.openrouter.key! : "");
    vi.stubEnv("AI_LIVE_MODE", "true");
    const { input, personaContext } = createComparisonInput(scenario);
    const deterministic = evaluateSdrInput(input);
    const start = performance.now();
    let firstTextMs: number | null = null;
    let partialCount = 0;
    const sample: Record<string, unknown> = { round, scenario: scenario.id, provider };
    samples.push(sample);
    try {
      const result = await simulateLeadResponse(input, {
        personaContext,
        abortSignal: AbortSignal.timeout(45_000),
        onPartial: ({ leadReplyText }) => {
          if (!leadReplyText) return;
          firstTextMs ??= Math.round(performance.now() - start);
          partialCount += 1;
        },
      });
      Object.assign(sample, {
        elapsedMs: Math.round(performance.now() - start), firstTextMs, partialCount, result,
      });
      console.info(JSON.stringify(sample));
      expect(result.modelUsed).toBe(`${provider}/${providers[provider].model}`);
      expect(result.aiFallbackReason).toBeUndefined();
      expect(result.totalTokens).toBeGreaterThan(0);
      expect(partialCount).toBeGreaterThan(0);
      expect(result.leadReplyText.length).toBeGreaterThan(0);
      expect(result.feedback.length).toBeGreaterThan(0);
      expect(result).toMatchObject({
        patienceDelta: deterministic.patienceDelta,
        currentPatience: deterministic.currentPatience,
        techniqueIdentified: deterministic.techniqueIdentified,
        gameOver: deterministic.gameOver,
        levelCompleted: deterministic.levelCompleted,
        bossUnlocked: deterministic.bossUnlocked,
        recoveryWinsNeeded: deterministic.recoveryWinsNeeded,
        telemetryVerbs: deterministic.telemetryVerbs,
        promptInjectionDetected: deterministic.promptInjectionDetected,
      });
    } catch (error) {
      // Provider error bodies may contain request details; retain only the error class.
      Object.assign(sample, { errorName: error instanceof Error ? error.name : "unknown", elapsedMs: Math.round(performance.now() - start) });
      throw error;
    }
  }, 60_000);
});
