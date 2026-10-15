import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildSdrActor } from "./support/actors";

const sessionId = "550e8400-e29b-41d4-a716-446655440000";

describe("recordCrmFieldAction", () => {
  afterEach(() => resetActionTestModules(["@/lib/supabase/read-store", "@/lib/supabase/mutation-store"]));

  it("rejects fields outside levels four and five before authenticating", async () => {
    const mocks = mockCrmAction();
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 3,
      phase: "simulation",
      currentPatience: 70,
      field: "authority",
      valueLength: 12,
      crmState: { authority: "Diretora" },
    });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.requireActionActor).not.toHaveBeenCalled();
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.recordCrmFieldEvent).not.toHaveBeenCalled();
  });

  it("records CRM telemetry only against the actor session and persisted state", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 4 as const,
      phase: "simulation" as const,
    };
    const mocks = mockCrmAction({ journey });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "simulation",
      currentPatience: 70,
      field: "authority",
      valueLength: 12,
      crmState: { authority: "Diretora" },
    });

    expect(result).toMatchObject({ ok: true });
    expect(mocks.ensureSimulationSession).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[1] }),
      expect.objectContaining({
        sessionId,
        levelId: 4,
        phase: "simulation",
        currentPatience: 70,
        crmState: { authority: "Diretora" },
      })
    );
    expect(mocks.recordCrmFieldEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: demoTenant.id,
        userId: demoUsers[1].id,
        sessionId,
      })
    );
  });

  it("does not record telemetry when the CRM session cannot be started", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 4 as const,
      phase: "simulation" as const,
    };
    const mocks = mockCrmAction({ journey });
    mocks.ensureSimulationSession.mockResolvedValue({
      mode: "failed",
      error: "session denied",
    });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "simulation",
      currentPatience: 70,
      field: "authority",
      valueLength: 12,
      crmState: { authority: "Diretora" },
    });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.recordCrmFieldEvent).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a CRM event that does not match the persisted journey state", async () => {
    const mocks = mockCrmAction({
      journey: {
        ...createInitialJourney(demoUsers[1].id),
        currentLevel: 5,
        phase: "simulation",
      },
    });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "simulation",
      currentPatience: 70,
      field: "authority",
      valueLength: 12,
      crmState: { authority: "Diretora" },
    });

    expect(result).toMatchObject({ ok: false });
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
    expect(mocks.recordCrmFieldEvent).not.toHaveBeenCalled();
  });

  it("rejects telemetry while the persisted boss fight is locked", async () => {
    const mocks = mockCrmAction({
      journey: {
        ...createInitialJourney(demoUsers[1].id),
        currentLevel: 4,
        phase: "boss",
        bossFightsUnlocked: {
          ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked,
          4: false,
        },
      },
    });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "boss",
      currentPatience: 70,
      field: "authority",
      valueLength: 12,
      crmState: { authority: "Diretora" },
    });

    expect(result).toMatchObject({ ok: false });
    expect(mocks.ensureSimulationSession).not.toHaveBeenCalled();
  });

  it("derives optional empty-field telemetry from the normalized CRM state", async () => {
    const mocks = mockCrmAction({
      journey: {
        ...createInitialJourney(demoUsers[1].id),
        currentLevel: 4,
        phase: "simulation",
      },
    });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "simulation",
      currentPatience: 70,
      field: "notes",
      valueLength: 99,
      crmState: {},
    });

    expect(result).toMatchObject({
      ok: true,
      telemetry: {
        verb: { id: "cleared-crm-field" },
        result: {
          success: true,
          score: { scaled: 0 },
          extensions: {
            field: "notes",
            required: false,
            completed: false,
            valueLength: 0,
            rawValueStoredInTelemetry: false,
          },
        },
      },
    });
    expect(mocks.recordCrmFieldEvent).toHaveBeenCalledOnce();
  });

  it("emits the closer scheduling contract only for a completed level-five agenda field", async () => {
    const mocks = mockCrmAction({
      journey: {
        ...createInitialJourney(demoUsers[1].id),
        currentLevel: 5,
        phase: "simulation",
      },
    });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 5,
      phase: "simulation",
      currentPatience: 70,
      field: "scheduledAt",
      valueLength: 1,
      crmState: { scheduledAt: " 2026-08-20T14:00 " },
    });

    expect(result).toMatchObject({
      ok: true,
      telemetry: {
        verb: { id: "scheduled-closer-meeting" },
        result: {
          success: true,
          score: { scaled: 1 },
          extensions: { required: true, completed: true, valueLength: 16 },
        },
      },
    });
    expect(mocks.recordCrmFieldEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        telemetry: [expect.objectContaining({ verb: expect.objectContaining({ id: "scheduled-closer-meeting" }) })],
      })
    );
  });

  it("surfaces a failed atomic CRM event without reporting success", async () => {
    const mocks = mockCrmAction({
      journey: {
        ...createInitialJourney(demoUsers[1].id),
        currentLevel: 4,
        phase: "simulation",
      },
    });
    mocks.recordCrmFieldEvent.mockResolvedValue({ mode: "failed", error: "rpc denied" });
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "simulation",
      currentPatience: 70,
      field: "pain",
      valueLength: 7,
      crmState: { pain: "Receita" },
    });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("returns the public action failure when a scoped read throws", async () => {
    const mocks = mockCrmAction();
    mocks.getOrCreateUserJourney.mockRejectedValue(new Error("database details"));
    const { recordCrmFieldAction } = await import("@/actions/crm");

    const result = await recordCrmFieldAction({
      sessionId,
      levelId: 4,
      phase: "simulation",
      currentPatience: 70,
      field: "pain",
      valueLength: 7,
      crmState: { pain: "Receita" },
    });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.recordCrmFieldEvent).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

function mockCrmAction({ journey = createInitialJourney(demoUsers[1].id) }: { journey?: ReturnType<typeof createInitialJourney> } = {}) {
  const requireActionActor = mockActionGuard(buildSdrActor(), "Falha ao registrar campo do CRM.");
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(journey);
  const ensureSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted", session: { stateVersion: 0 } });
  const recordCrmFieldEvent = vi.fn().mockResolvedValue({ mode: "persisted" });
  const revalidatePath = vi.fn();

  vi.doMock("@/lib/supabase/read-store", () => ({ getOrCreateUserJourney }));
  vi.doMock("@/lib/supabase/mutation-store", () => ({
    ensureSimulationSession,
    recordCrmFieldEvent,
  }));
  vi.doMock("next/cache", () => ({ revalidatePath }));
  return {
    requireActionActor,
    getOrCreateUserJourney,
    ensureSimulationSession,
    recordCrmFieldEvent,
    revalidatePath,
  };
}
