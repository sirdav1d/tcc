import { afterEach, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { simulateLeadResponse } from "@/lib/ai/simulator";

afterEach(() => vi.unstubAllEnvs());

it.skipIf(process.env.RUN_OPENROUTER_LIVE !== "true")(
  "streams a real OpenRouter response through the production simulator without fallback",
  async () => {
    expect(process.env.OPENROUTER_API_KEY).toBeTruthy();
    expect(process.env.OPENROUTER_MODEL?.endsWith(":free")).toBe(true);
    vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("AI_LIVE_MODE", "true");
    const partials: string[] = [];
    const result = await simulateLeadResponse({
      tenant: demoTenant,
      tenantConfig: demoTenantConfig,
      user: demoUsers[1],
      sessionId: crypto.randomUUID(),
      levelId: 1,
      phase: "simulation",
      currentPatience: 100,
      message: "Como funciona a operação comercial de vocês e quantos SDRs trabalham na equipe hoje?",
      journey: { ...createInitialJourney(demoUsers[1].id), currentLevel: 1, phase: "simulation" },
    }, {
      abortSignal: AbortSignal.timeout(45_000),
      onPartial: ({ leadReplyText }) => { if (leadReplyText) partials.push(leadReplyText); },
    });
    expect(result.modelUsed).toBe(`openrouter/${process.env.OPENROUTER_MODEL}`);
    expect(result.leadReplyText.length).toBeGreaterThan(0);
    expect(result.feedback.length).toBeGreaterThan(0);
    expect(result.totalTokens).toBeGreaterThan(0);
    expect(result.estimatedCostUsd).toBe(0);
    expect(partials.length).toBeGreaterThan(0);
    expect(result.aiFallbackReason).toBeUndefined();
  },
  60_000
);
