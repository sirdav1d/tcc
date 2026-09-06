import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/constants/level-zero";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildAdminActor, buildSdrActor } from "./support/actors";
import { levelZeroEvidence } from "./support/level-zero";

const sessionId = "550e8400-e29b-41d4-a716-446655440000";

describe("game server actions", () => {
  it("rejects a forged maximum score without learning evidence", async () => {
    const mocks = mockGameActions();
    const { completeLevelZeroAction } = await import("@/actions/game");
    const result = await completeLevelZeroAction({
      action: "complete-level-zero", sessionId, flashcardsReviewed: 4, matchScore: 4,
    });
    expect(result.ok).toBe(false);
    expect(mocks.completeLevelZero).not.toHaveBeenCalled();
  });

  it("recomputes learning results and rejects incorrect answers despite a claimed maximum score", async () => {
    const mocks = mockGameActions();
    const { completeLevelZeroAction } = await import("@/actions/game");
    const result = await completeLevelZeroAction({
      ...completeLevelZeroInput(), ...levelZeroEvidence,
      matchScore: 6,
      answers: { ...levelZeroEvidence.answers, budget: "authority" },
    });
    expect(result.ok).toBe(false);
    expect(mocks.completeLevelZero).not.toHaveBeenCalled();
  });

  it.each([
    { reviewedDiscCards: ["disc-d", "disc-d", "disc-i", "disc-s"] },
    { reviewedMethodologyCards: ["budget", "authority", "need", "unknown"] },
    { leadDraft: { ...levelZeroEvidence.leadDraft, budget: "   " } },
    { answers: { ...levelZeroEvidence.answers, disc: "pressure" } },
    { answers: { ...levelZeroEvidence.answers, handoff: "qualified" } },
  ])("rejects incomplete or incorrect evidence before persistence: %j", async (evidence) => {
    const mocks = mockGameActions();
    const { completeLevelZeroAction } = await import("@/actions/game");
    const result = await completeLevelZeroAction({ ...completeLevelZeroInput(), ...evidence });
    expect(result.ok).toBe(false);
    expect(mocks.completeLevelZero).not.toHaveBeenCalled();
  });
  afterEach(() => resetActionTestModules(["@/lib/supabase/read-store", "@/lib/supabase/mutation-store"]));

  it("rejects incomplete level zero before authenticating or mutating", async () => {
    const mocks = mockGameActions();
    const { completeLevelZeroAction } = await import("@/actions/game");

    const result = await completeLevelZeroAction({
      action: "complete-level-zero",
      sessionId,
      flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
      matchScore: LEVEL_ZERO_MATCHES.length - 1,
    });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.requireActionActor).not.toHaveBeenCalled();
    expect(mocks.completeLevelZero).not.toHaveBeenCalled();
  });

  it("treats an already completed journey as idempotent without calling the completion RPC", async () => {
    const completedJourney = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1 as const,
      phase: "briefing" as const,
      completedLevels: [0 as const],
    };
    const mocks = mockGameActions({ journey: completedJourney });
    const { completeLevelZeroAction } = await import("@/actions/game");

    const result = await completeLevelZeroAction(completeLevelZeroInput());

    expect(result).toMatchObject({ ok: true, alreadyCompleted: true, journey: completedJourney });
    expect(mocks.requireActionActor).toHaveBeenCalledWith("sdr");
    expect(mocks.completeLevelZero).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("persists the completed journey with structured telemetry and revalidates the SDR route", async () => {
    const journey = createInitialJourney(demoUsers[1].id);
    const mocks = mockGameActions({ journey });
    const { completeLevelZeroAction } = await import("@/actions/game");

    const result = await completeLevelZeroAction(completeLevelZeroInput());

    expect(result).toMatchObject({
      ok: true,
      journey: expect.objectContaining({ currentLevel: 1, completedLevels: [0] }),
    });
    expect(mocks.completeLevelZero).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: demoTenant.id,
        userId: demoUsers[1].id,
        sessionId,
        journey: expect.objectContaining({ currentLevel: 1, completedLevels: [0] }),
        telemetry: expect.any(Array),
      })
    );
    const persistenceInput = mocks.completeLevelZero.mock.calls[0][0];
    expect(persistenceInput.telemetry).toHaveLength(LEVEL_ZERO_FLASHCARDS.length + 1);
    expect(persistenceInput.telemetry).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          verb: expect.objectContaining({ id: "completed-level-zero" }),
          context: expect.objectContaining({
            extensions: expect.objectContaining({ tenantId: demoTenant.id, userId: demoUsers[1].id, sessionId }),
          }),
        }),
        ...LEVEL_ZERO_FLASHCARDS.map((flashcard) =>
          expect.objectContaining({
            verb: expect.objectContaining({ id: "reviewed-flashcard" }),
            object: expect.objectContaining({ id: `level-0-flashcard-${flashcard.id}` }),
          })
        ),
      ])
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sdr");
  });

  it("fails safely without revalidating when level zero persistence fails", async () => {
    const mocks = mockGameActions({ completeLevelZeroResult: { mode: "failed", error: "unavailable" } });
    const { completeLevelZeroAction } = await import("@/actions/game");

    const result = await completeLevelZeroAction(completeLevelZeroInput());

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.completeLevelZero).toHaveBeenCalledOnce();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps an SDR restricted to the current persisted level", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
    };
    const mocks = mockGameActions({ journey });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({ action: "set-phase", levelId: 3, phase: "simulation" });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
  });

  it("lets an admin select another positive arena level and persists that override", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[0].id),
      currentLevel: 5 as const,
      phase: "simulation" as const,
      completedLevels: [0 as const, 1 as const, 2 as const, 3 as const, 4 as const],
    };
    const mocks = mockGameActions({ actor: buildAdminActor(), journey });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({ action: "set-phase", levelId: 2, phase: "briefing" });

    expect(result).toMatchObject({
      ok: true,
      journey: expect.objectContaining({ currentLevel: 2, phase: "briefing" }),
    });
    expect(mocks.saveUserJourney).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[0] }),
      expect.objectContaining({ currentLevel: 2, phase: "briefing" })
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sdr");
  });

  it("rejects the boss phase for level zero because that level has no boss", async () => {
    const mocks = mockGameActions({ journey: createInitialJourney(demoUsers[1].id) });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({ action: "set-phase", levelId: 0, phase: "boss" });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
  });

  it("blocks a boss phase that is locked in the persisted journey", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
      bossFightsUnlocked: { ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked, 2: false },
    };
    const mocks = mockGameActions({ journey });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({ action: "set-phase", levelId: 2, phase: "boss" });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
  });

  it("allows a current unlocked boss phase and persists the authenticated journey", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
      bossFightsUnlocked: { ...createInitialJourney(demoUsers[1].id).bossFightsUnlocked, 2: true },
    };
    const mocks = mockGameActions({ journey });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({ action: "set-phase", levelId: 2, phase: "boss" });

    expect(result).toMatchObject({ ok: true, journey: expect.objectContaining({ phase: "boss" }) });
    expect(mocks.requireActionActor).toHaveBeenCalledWith("sdr");
    expect(mocks.saveUserJourney).toHaveBeenCalledWith(
      expect.objectContaining({ tenant: demoTenant, user: demoUsers[1] }),
      expect.objectContaining({ currentLevel: 2, phase: "boss" })
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sdr");
  });

  it("fails safely without revalidating when phase persistence fails", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
    };
    const mocks = mockGameActions({ journey, saveUserJourneyResult: { mode: "failed", error: "unavailable" } });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({ action: "set-phase", levelId: 2, phase: "warmup" });

    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.saveUserJourney).toHaveBeenCalledOnce();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

function completeLevelZeroInput() {
  return {
    action: "complete-level-zero" as const,
    sessionId,
    ...levelZeroEvidence,
  };
}

function mockGameActions({
  actor = buildSdrActor(),
  journey = createInitialJourney(actor.user.id),
  completeLevelZeroResult = { mode: "persisted" as const },
  saveUserJourneyResult = { mode: "persisted" as const },
}: {
  actor?: ReturnType<typeof buildAdminActor>;
  journey?: ReturnType<typeof createInitialJourney>;
  completeLevelZeroResult?: { mode: "persisted" } | { mode: "failed"; error: string };
  saveUserJourneyResult?: { mode: "persisted" } | { mode: "failed"; error: string };
} = {}) {
  const requireActionActor = mockActionGuard(actor, "action failed");
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(journey);
  const completeLevelZero = vi.fn().mockResolvedValue(completeLevelZeroResult);
  const saveUserJourney = vi.fn().mockResolvedValue(saveUserJourneyResult);
  const revalidatePath = vi.fn();

  vi.doMock("@/lib/supabase/read-store", () => ({ getOrCreateUserJourney }));
  vi.doMock("@/lib/supabase/mutation-store", () => ({ completeLevelZero, saveUserJourney }));
  vi.doMock("next/cache", () => ({ revalidatePath }));
  return { requireActionActor, getOrCreateUserJourney, completeLevelZero, saveUserJourney, revalidatePath };
}
