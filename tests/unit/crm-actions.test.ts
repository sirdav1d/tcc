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

    expect(result).toEqual({ ok: false, error: "session denied" });
    expect(mocks.recordCrmFieldEvent).not.toHaveBeenCalled();
  });
});

function mockCrmAction({ journey = createInitialJourney(demoUsers[1].id) }: { journey?: ReturnType<typeof createInitialJourney> } = {}) {
  const requireActionActor = mockActionGuard(buildSdrActor(), "Falha ao registrar campo do CRM.");
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(journey);
  const ensureSimulationSession = vi.fn().mockResolvedValue({ mode: "persisted" });
  const recordCrmFieldEvent = vi.fn().mockResolvedValue({ mode: "persisted" });

  vi.doMock("@/lib/supabase/read-store", () => ({ getOrCreateUserJourney }));
  vi.doMock("@/lib/supabase/mutation-store", () => ({
    ensureSimulationSession,
    recordCrmFieldEvent,
  }));
  vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));
  return {
    requireActionActor,
    getOrCreateUserJourney,
    ensureSimulationSession,
    recordCrmFieldEvent,
  };
}
