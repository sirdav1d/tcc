import "./support/ai-quota-mocks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney, evaluateSdrInput } from "@/helpers/game/pedagogy";
import type { SimulationInput } from "@/types/domain";

vi.mock("ai", async (original) => ({
  ...await original<typeof import("ai")>(),
  Output: {
    object: vi.fn((value) => value),
  },
  streamText: vi.fn(),
}));

async function* emptyPartialOutputStream() {}

function createBossLossInput(): SimulationInput {
  const user = demoUsers[1];

  return {
    tenant: demoTenant,
    tenantConfig: demoTenantConfig,
    user,
    journey: {
      ...createInitialJourney(user.id),
      currentLevel: 2,
      phase: "boss",
      bossFightsUnlocked: {
        ...createInitialJourney(user.id).bossFightsUnlocked,
        2: true,
      },
    },
    levelId: 2,
    phase: "boss",
    sessionId: "authority-test-session",
    message: "legal, quer comprar?",
    currentPatience: 70,
  };
}

function createBossWinInput(): SimulationInput {
  return {
    ...createBossLossInput(),
    message: "Qual impacto essa dor causa hoje no processo e no orcamento?",
  };
}

async function mockLiveModelOutput(output: Record<string, unknown>) {
  const { streamText } = await import("ai");
  vi.stubEnv("AI_LIVE_MODE", "true");
  vi.stubEnv("GROQ_API_KEY", "fake-key");
  vi.mocked(streamText).mockReturnValueOnce({
    partialOutputStream: emptyPartialOutputStream(),
    output: Promise.resolve(output),
    totalUsage: Promise.resolve({
      inputTokens: 12,
      outputTokens: 8,
      totalTokens: 20,
    }),
  } as never);
}

describe("simulation authority", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("keeps deterministic state when the live model attempts to turn a boss loss into a win", async () => {
    const input = createBossLossInput();
    const deterministic = evaluateSdrInput(input);
    await mockLiveModelOutput({
      leadReplyText: "Ótimo, você venceu o boss.",
      feedback: "Excelente condução.",
      patienceDelta: 40,
      techniqueIdentified: "fechamento",
      gameOver: false,
      levelCompleted: true,
    });

    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const result = await simulateLeadResponse(input);

    expect(deterministic.gameOver).toBe(true);
    expect(result).toMatchObject({
      leadReplyText: "Ótimo, você venceu o boss.",
      feedback: "Excelente condução.",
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
  });

  it("keeps deterministic state when the live model attempts to turn a boss win into a loss", async () => {
    const input = createBossWinInput();
    const deterministic = evaluateSdrInput(input);
    await mockLiveModelOutput({
      leadReplyText: "Não quero continuar esta conversa.",
      feedback: "A condução falhou.",
      patienceDelta: -50,
      techniqueIdentified: "superficial",
      gameOver: true,
      levelCompleted: false,
    });

    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const result = await simulateLeadResponse(input);

    expect(deterministic.levelCompleted).toBe(true);
    expect(result).toMatchObject({
      leadReplyText: "Não quero continuar esta conversa.",
      feedback: "A condução falhou.",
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
  });
});
