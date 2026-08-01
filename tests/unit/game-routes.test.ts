import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/helpers/game/level-zero";
import { createXapiStatement } from "@/lib/telemetry/xapi";

const sessionId = "11111111-1111-4111-8111-111111111111";
const actor = {
  user: demoUsers[1],
  tenant: demoTenant,
  supabaseUserId: demoUsers[1].id,
  demoMode: false,
};

describe("game state route", () => {
  afterEach(() => {
    unmockGameRoutes();
  });

  it("returns the persisted SDR journey state", async () => {
    const journey = createInitialJourney(demoUsers[1].id);
    const mocks = mockGameStateRoute({ journey });

    const { GET } = await import("@/app/api/game/state/route");
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.requireRouteActor).toHaveBeenCalledWith("sdr");
    expect(mocks.getOrCreateUserJourney).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant })
    );
    expect(payload.journey).toEqual(journey);
    expect(payload.user).toEqual(demoUsers[1]);
    expect(payload.demoMode).toBe(false);
  });

  it("completes level zero, persists the next journey, and records xAPI telemetry", async () => {
    const journey = createInitialJourney(demoUsers[1].id);
    const mocks = mockGameStateRoute({ journey });

    const { POST } = await import("@/app/api/game/state/route");
    const response = await POST(
      new Request("https://app.test/api/game/state", {
        method: "POST",
        body: JSON.stringify({
          action: "complete-level-zero",
          sessionId,
          flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
          matchScore: LEVEL_ZERO_MATCHES.length,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.ensureSimulationSession).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant }),
      expect.objectContaining({
        sessionId,
        levelId: 0,
        phase: "warmup",
        currentPatience: 70,
        crmState: {},
      })
    );
    expect(mocks.saveUserJourney).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant }),
      expect.objectContaining({
        currentLevel: 1,
        phase: "briefing",
        completedLevels: [0],
        recoveryWinsNeeded: 0,
        consecutiveSimulationWins: 0,
      })
    );
    expect(mocks.persistTelemetryRecord).toHaveBeenCalledTimes(
      LEVEL_ZERO_FLASHCARDS.length + 1
    );
    expect(mocks.persistTelemetryRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: demoTenant.id,
        userId: demoUsers[1].id,
        sessionId,
        xapiStatement: expect.objectContaining({
          verb: expect.objectContaining({ id: "answered-flashcard" }),
          result: expect.objectContaining({
            extensions: expect.objectContaining({
              flashcardId: LEVEL_ZERO_FLASHCARDS[0].id,
              aiUsed: false,
            }),
          }),
        }),
      })
    );
    expect(mocks.persistTelemetryRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: demoTenant.id,
        userId: demoUsers[1].id,
        sessionId,
        xapiStatement: expect.objectContaining({
          verb: expect.objectContaining({ id: "completed-level-zero" }),
          context: expect.objectContaining({
            extensions: expect.objectContaining({
              tenantId: demoTenant.id,
              levelId: 0,
              phase: "warmup",
            }),
          }),
          result: expect.objectContaining({
            score: expect.objectContaining({ scaled: 1 }),
            extensions: expect.objectContaining({
              flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
              matchScore: LEVEL_ZERO_MATCHES.length,
              matchTotal: LEVEL_ZERO_MATCHES.length,
              aiUsed: false,
            }),
          }),
        }),
      })
    );
    expect(mocks.completeSimulationSession).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant }),
      expect.objectContaining({
        sessionId,
        currentPatience: 70,
        status: "completed",
        crmState: {},
      })
    );
    expect(payload.journey.currentLevel).toBe(1);
    expect(payload.telemetry).toHaveLength(LEVEL_ZERO_FLASHCARDS.length + 1);
    expect(payload.completionTelemetry.verb.id).toBe("completed-level-zero");
    expect(payload.sessionPersistence).toEqual({ mode: "persisted" });
    expect(payload.sessionCompletionPersistence).toEqual({ mode: "persisted" });
    expect(payload.journeyPersistence).toEqual({ mode: "persisted" });
    expect(payload.telemetryPersistence).toEqual(
      Array.from({ length: LEVEL_ZERO_FLASHCARDS.length + 1 }, () => ({
        mode: "persisted",
      }))
    );
  });

  it("rejects incomplete level zero completion before persistence", async () => {
    const journey = createInitialJourney(demoUsers[1].id);
    const mocks = mockGameStateRoute({ journey });

    const { POST } = await import("@/app/api/game/state/route");
    const response = await POST(
      new Request("https://app.test/api/game/state", {
        method: "POST",
        body: JSON.stringify({
          action: "complete-level-zero",
          sessionId,
          flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
          matchScore: LEVEL_ZERO_MATCHES.length - 1,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(422);
    expect(payload.error).toBe(
      "Nível 0 exige revisar todos os fundamentos e acertar o matching."
    );
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
  });

  it("treats repeated level zero completion as idempotent without duplicate side effects", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1 as const,
      phase: "briefing" as const,
      completedLevels: [0 as const],
    };
    const mocks = mockGameStateRoute({ journey });

    const { POST } = await import("@/app/api/game/state/route");
    const response = await POST(
      new Request("https://app.test/api/game/state", {
        method: "POST",
        body: JSON.stringify({
          action: "complete-level-zero",
          sessionId,
          flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
          matchScore: LEVEL_ZERO_MATCHES.length,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.alreadyCompleted).toBe(true);
    expect(payload.journey).toEqual(journey);
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
    expect(mocks.completeSimulationSession).not.toHaveBeenCalled();
  });

  it("rejects invalid level zero completion payloads before persistence", async () => {
    const journey = createInitialJourney(demoUsers[1].id);
    const mocks = mockGameStateRoute({ journey });

    const { POST } = await import("@/app/api/game/state/route");
    const response = await POST(
      new Request("https://app.test/api/game/state", {
        method: "POST",
        body: JSON.stringify({
          action: "complete-level-zero",
          sessionId,
          flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length + 1,
          matchScore: LEVEL_ZERO_MATCHES.length,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error).toBe("Payload inválido");
    expect(mocks.requireRouteActor).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
  });

  it("persists an allowed phase change for the current level", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
      bossFightsUnlocked: {
        ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked,
        2: true,
      },
    };
    const mocks = mockGameStateRoute({ journey });

    const { POST } = await import("@/app/api/game/state/route");
    const response = await POST(
      new Request("https://app.test/api/game/state", {
        method: "POST",
        body: JSON.stringify({
          action: "set-phase",
          levelId: 2,
          phase: "boss",
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.saveUserJourney).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant }),
      expect.objectContaining({
        currentLevel: 2,
        phase: "boss",
      })
    );
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
    expect(payload.journey.phase).toBe("boss");
  });

  it("blocks phase changes into a locked boss fight", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
      bossFightsUnlocked: {
        ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked,
        2: false,
      },
    };
    const mocks = mockGameStateRoute({ journey });

    const { POST } = await import("@/app/api/game/state/route");
    const response = await POST(
      new Request("https://app.test/api/game/state", {
        method: "POST",
        body: JSON.stringify({
          action: "set-phase",
          levelId: 2,
          phase: "boss",
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(423);
    expect(payload.error).toBe("Boss fight bloqueada pela jornada atual.");
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
  });
});

describe("simulation route journey enforcement", () => {
  afterEach(() => {
    unmockGameRoutes();
  });

  it("blocks live boss attempts when the persisted journey has the boss locked", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "boss" as const,
      bossFightsUnlocked: {
        ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked,
        2: false,
      },
    };
    const mocks = mockSimulationMessageRoute({ journey });

    const { POST } = await import("@/app/api/simulations/message/route");
    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 2,
          phase: "boss",
          message: "Quero tentar o boss agora.",
          currentPatience: 70,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(423);
    expect(payload.error).toBe("Boss fight bloqueada pela jornada atual.");
    expect(mocks.getTenantConfig).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.simulateLeadResponse).not.toHaveBeenCalled();
  });

  it("rejects live simulation requests above the persisted current level", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
    };
    const mocks = mockSimulationMessageRoute({ journey });

    const { POST } = await import("@/app/api/simulations/message/route");
    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 5,
          phase: "simulation",
          message: "Quero pular para o fechamento.",
          currentPatience: 70,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.error).toBe("Nível solicitado acima da jornada persistida.");
    expect(mocks.getTenantConfig).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.simulateLeadResponse).not.toHaveBeenCalled();
  });

  it("blocks duplicate processed simulation sessions before side effects", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
    };
    const mocks = mockSimulationMessageRoute({
      journey,
      recordedAiUsageForSession: true,
    });

    const { POST } = await import("@/app/api/simulations/message/route");
    const response = await POST(
      new Request("https://app.test/api/simulations/message", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 2,
          phase: "simulation",
          message: "Qual impacto isso causa hoje?",
          currentPatience: 70,
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.error).toBe(
      "Sessão de simulação já processada. Gere uma nova tentativa."
    );
    expect(mocks.getTenantConfig).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.simulateLeadResponse).not.toHaveBeenCalled();
  });
});

describe("telemetry route actor enforcement", () => {
  afterEach(() => {
    unmockGameRoutes();
  });

  it("rejects telemetry whose actor does not match the authenticated SDR", async () => {
    const mocks = mockTelemetryRoute();
    const statement = createXapiStatement({
      tenantId: actor.tenant.id,
      userId: "other-user",
      sessionId,
      actorName: "Outro SDR",
      verbId: "retained-patience",
      verbDisplay: "manteve paciencia",
      objectId: "level-1",
      objectName: "Nivel 1",
      levelId: 1,
      phase: "simulation",
      score: 1,
    });

    const { POST } = await import("@/app/api/telemetry/route");
    const response = await POST(
      new Request("https://app.test/api/telemetry", {
        method: "POST",
        body: JSON.stringify(statement),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload.error).toBe("Ator do evento não corresponde ao usuário autenticado.");
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
  });

  it("rejects telemetry whose context user differs from the authenticated SDR", async () => {
    const mocks = mockTelemetryRoute();
    const statement = createXapiStatement({
      tenantId: actor.tenant.id,
      userId: actor.user.id,
      sessionId,
      actorName: actor.user.fullName,
      verbId: "retained-patience",
      verbDisplay: "manteve paciencia",
      objectId: "level-1",
      objectName: "Nivel 1",
      levelId: 1,
      phase: "simulation",
      score: 1,
    });

    const { POST } = await import("@/app/api/telemetry/route");
    const response = await POST(
      new Request("https://app.test/api/telemetry", {
        method: "POST",
        body: JSON.stringify({
          ...statement,
          context: {
            extensions: {
              ...statement.context.extensions,
              userId: "other-user",
            },
          },
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload.error).toBe("Usuário do evento não corresponde ao usuário autenticado.");
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
  });
});

describe("CRM field route journey enforcement", () => {
  afterEach(() => {
    unmockGameRoutes();
  });

  it("rejects CRM telemetry when the persisted journey does not match the requested state", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 4 as const,
      phase: "simulation" as const,
    };
    const mocks = mockCrmFieldRoute({ journey });

    const { POST } = await import("@/app/api/simulations/crm-field/route");
    const response = await POST(
      new Request("https://app.test/api/simulations/crm-field", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 5,
          phase: "boss",
          currentPatience: 70,
          field: "authority",
          valueLength: 12,
          crmState: {},
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.error).toBe("Nível solicitado acima da jornada persistida.");
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.persistTelemetryRecord).not.toHaveBeenCalled();
  });

  it("records CRM field telemetry without storing raw CRM values", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 4 as const,
      phase: "simulation" as const,
    };
    const mocks = mockCrmFieldRoute({ journey });

    const { POST } = await import("@/app/api/simulations/crm-field/route");
    const authority = "Diretor financeiro";
    const response = await POST(
      new Request("https://app.test/api/simulations/crm-field", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 4,
          phase: "simulation",
          currentPatience: 70,
          field: "authority",
          valueLength: 1,
          crmState: {
            authority,
          },
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.ensureSimulationSession).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant }),
      expect.objectContaining({
        sessionId,
        levelId: 4,
        phase: "simulation",
        crmState: { authority },
      })
    );
    expect(mocks.persistTelemetryRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        xapiStatement: expect.objectContaining({
          verb: expect.objectContaining({ id: "filled-crm-field" }),
          result: expect.objectContaining({
            extensions: expect.objectContaining({
              field: "authority",
              valueLength: authority.length,
              rawValueStoredInTelemetry: false,
            }),
          }),
        }),
      })
    );
    expect(JSON.stringify(payload.telemetry)).not.toContain(authority);
  });

  it("does not classify level 4 scheduledAt as a closer meeting", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 4 as const,
      phase: "simulation" as const,
    };
    const mocks = mockCrmFieldRoute({ journey });
    const scheduledAt = "2026-07-10T14:30";

    const { POST } = await import("@/app/api/simulations/crm-field/route");
    const response = await POST(
      new Request("https://app.test/api/simulations/crm-field", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 4,
          phase: "simulation",
          currentPatience: 70,
          field: "scheduledAt",
          valueLength: 1,
          crmState: {
            scheduledAt,
          },
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(mocks.persistTelemetryRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        xapiStatement: expect.objectContaining({
          verb: expect.objectContaining({ id: "filled-crm-field" }),
          result: expect.objectContaining({
            extensions: expect.objectContaining({
              field: "scheduledAt",
              required: false,
              valueLength: scheduledAt.length,
            }),
          }),
        }),
      })
    );
  });

  it("records level 5 closer scheduling without storing the raw scheduled time in xAPI", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 5 as const,
      phase: "simulation" as const,
    };
    const mocks = mockCrmFieldRoute({ journey });
    const scheduledAt = "2026-07-10T14:30";

    const { POST } = await import("@/app/api/simulations/crm-field/route");
    const response = await POST(
      new Request("https://app.test/api/simulations/crm-field", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          levelId: 5,
          phase: "simulation",
          currentPatience: 70,
          field: "scheduledAt",
          valueLength: scheduledAt.length,
          crmState: {
            scheduledAt,
          },
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.ensureSimulationSession).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1], tenant: demoTenant }),
      expect.objectContaining({
        sessionId,
        levelId: 5,
        phase: "simulation",
        crmState: { scheduledAt },
      })
    );
    expect(mocks.persistTelemetryRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        xapiStatement: expect.objectContaining({
          verb: expect.objectContaining({ id: "scheduled-closer-meeting" }),
          result: expect.objectContaining({
            extensions: expect.objectContaining({
              field: "scheduledAt",
              valueLength: scheduledAt.length,
              required: true,
              rawValueStoredInTelemetry: false,
            }),
          }),
        }),
      })
    );
    expect(JSON.stringify(payload.telemetry)).not.toContain(scheduledAt);
  });
});

function mockGameStateRoute(input: {
  journey: ReturnType<typeof createInitialJourney>;
}) {
  const requireRouteActor = vi.fn().mockResolvedValue(actor);
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(input.journey);
  const saveUserJourney = vi.fn().mockResolvedValue({ mode: "persisted" });
  const ensureSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted" });
  const completeSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted" });
  const persistTelemetryRecord = vi.fn().mockResolvedValue({ mode: "persisted" });

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor,
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/store", () => ({
    completeSimulationSession,
    ensureSimulationSession,
    getOrCreateUserJourney,
    saveUserJourney,
  }));
  vi.doMock("@/lib/telemetry/store", () => ({
    persistTelemetryRecord,
  }));

  return {
    requireRouteActor,
    completeSimulationSession,
    ensureSimulationSession,
    getOrCreateUserJourney,
    saveUserJourney,
    persistTelemetryRecord,
  };
}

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
  const completeSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted" });
  const saveUserJourney = vi.fn().mockResolvedValue({ mode: "persisted" });
  const simulateLeadResponse = vi.fn();

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor,
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/store", () => ({
    completeSimulationSession,
    ensureSimulationSession,
    getOrCreateUserJourney,
    getTenantConfig,
    hasRecordedAiUsageForSession,
    saveUserJourney,
  }));
  vi.doMock("@/lib/ai/simulator", () => ({
    simulateLeadResponse,
  }));
  vi.doMock("@/lib/telemetry/store", () => ({
    persistAiUsage: vi.fn().mockResolvedValue({ mode: "persisted" }),
    persistTelemetryRecord: vi.fn().mockResolvedValue({ mode: "persisted" }),
  }));

  return {
    requireRouteActor,
    getOrCreateUserJourney,
    getTenantConfig,
    hasRecordedAiUsageForSession,
    ensureSimulationSession,
    simulateLeadResponse,
  };
}

function mockTelemetryRoute() {
  const requireRouteActor = vi.fn().mockResolvedValue(actor);
  const persistTelemetryRecord = vi.fn().mockResolvedValue({ mode: "persisted" });

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor,
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/telemetry/store", () => ({
    persistTelemetryRecord,
  }));

  return {
    requireRouteActor,
    persistTelemetryRecord,
  };
}

function mockCrmFieldRoute(input: {
  journey: ReturnType<typeof createInitialJourney>;
}) {
  const requireRouteActor = vi.fn().mockResolvedValue(actor);
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(input.journey);
  const ensureSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted" });
  const persistTelemetryRecord = vi.fn().mockResolvedValue({ mode: "persisted" });

  vi.doMock("@/lib/auth/route-guard", () => ({
    requireRouteActor,
    authRouteErrorResponse: vi.fn(() => null),
  }));
  vi.doMock("@/lib/supabase/store", () => ({
    ensureSimulationSession,
    getOrCreateUserJourney,
  }));
  vi.doMock("@/lib/telemetry/store", () => ({
    persistTelemetryRecord,
  }));

  return {
    requireRouteActor,
    getOrCreateUserJourney,
    ensureSimulationSession,
    persistTelemetryRecord,
  };
}

function unmockGameRoutes() {
  vi.doUnmock("@/lib/auth/route-guard");
  vi.doUnmock("@/lib/supabase/store");
  vi.doUnmock("@/lib/ai/simulator");
  vi.doUnmock("@/lib/telemetry/store");
  vi.resetModules();
  vi.restoreAllMocks();
}
