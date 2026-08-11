import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildSdrActor } from "./support/actors";
import { createSimulationMessageRequest } from "./support/requests";

const sessionId = "11111111-1111-4111-8111-111111111111";
const actor = buildSdrActor();

describe("simulation route journey enforcement", () => {
  afterEach(unmockSimulationMessageRoute);

  it("rejects a fractional level identifier before authenticating the request", async () => {
    const mocks = mockSimulationMessageRoute({
      journey: { ...createInitialJourney(demoUsers[1].id), currentLevel: 1, phase: "simulation" },
    });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(
      createSimulationMessageRequest({ sessionId, levelId: 1.5, phase: "simulation", message: "Qual impacto isso gera hoje?" })
    );

    expect(response.status).toBe(400);
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
  });

  it("rejects an oversized simulation message before authenticating the request", async () => {
    const mocks = mockSimulationMessageRoute({ journey: createInitialJourney(demoUsers[1].id) });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(createSimulationMessageRequest({ sessionId, message: "a".repeat(4_001) }));

    expect(response.status).toBe(400);
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
  });

  it("blocks live boss attempts when the persisted journey has the boss locked", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "boss" as const,
      bossFightsUnlocked: { ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked, 2: false },
    };
    const mocks = mockSimulationMessageRoute({ journey });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(
      createSimulationMessageRequest({
        sessionId,
        levelId: 2,
        phase: "boss",
        message: "Quero tentar o boss agora.",
        currentPatience: 70,
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(423);
    expect(payload.error).toBe("Boss fight bloqueada pela jornada atual.");
    expect(mocks.getTenantConfig).toHaveBeenCalledWith(actor);
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
  });

  it("blocks duplicate processed simulation sessions before side effects", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
    };
    const mocks = mockSimulationMessageRoute({ journey, recordedAiUsageForSession: true });
    const { POST } = await import("@/app/api/simulations/message/route");

    const response = await POST(
      createSimulationMessageRequest({
        sessionId,
        levelId: 2,
        phase: "simulation",
        message: "Qual impacto isso causa hoje?",
        currentPatience: 70,
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.error).toBe("Sessão de simulação já processada. Gere uma nova tentativa.");
    expect(mocks.getTenantConfig).toHaveBeenCalledWith(actor);
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
  });
});

function mockSimulationMessageRoute(input: {
  journey: ReturnType<typeof createInitialJourney>;
  recordedAiUsageForSession?: boolean;
}) {
  const requireRouteActor = vi.fn().mockResolvedValue(actor);
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(input.journey);
  const getTenantConfig = vi.fn().mockResolvedValue(demoTenantConfig);
  const hasRecordedAiUsageForSession = vi
    .fn()
    .mockResolvedValue(input.recordedAiUsageForSession ?? false);
  const ensureSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted" });
  const commitSimulationOutcome = vi.fn().mockResolvedValue({ mode: "persisted" });

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor,
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/read-store", () => ({
    getOrCreateUserJourney,
    getTenantConfig,
    hasRecordedAiUsageForSession,
  }));
  vi.doMock("@/lib/supabase/mutation-store", () => ({
    commitSimulationOutcome,
    ensureSimulationSession,
  }));
  vi.doMock("@/lib/ai/simulator", () => ({ simulateLeadResponse: vi.fn() }));

  return { requireRouteActor, getTenantConfig, ensureSimulationSession };
}

function unmockSimulationMessageRoute() {
  vi.doUnmock("@/lib/auth/route-guard");
  vi.doUnmock("@/lib/supabase/read-store");
  vi.doUnmock("@/lib/supabase/mutation-store");
  vi.doUnmock("@/lib/ai/simulator");
  vi.resetModules();
  vi.restoreAllMocks();
}
