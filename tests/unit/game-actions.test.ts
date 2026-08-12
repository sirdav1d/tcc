import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/helpers/game/level-zero";
import { mockActionGuard, resetActionTestModules } from "./support/actions";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const sessionId = "550e8400-e29b-41d4-a716-446655440000";

describe("game server actions", () => {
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

  it("commits level zero once and treats a completed journey as idempotent", async () => {
    const completedJourney = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 1 as const,
      phase: "briefing" as const,
      completedLevels: [0 as const],
    };
    const mocks = mockGameActions({ journey: completedJourney });
    const { completeLevelZeroAction } = await import("@/actions/game");

    const result = await completeLevelZeroAction({
      action: "complete-level-zero",
      sessionId,
      flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
      matchScore: LEVEL_ZERO_MATCHES.length,
    });

    expect(result).toMatchObject({ ok: true, alreadyCompleted: true, journey: completedJourney });
    expect(mocks.completeLevelZero).not.toHaveBeenCalled();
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
  });

  it("lets an admin select another arena level and persists that level with its phase", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[0].id),
      currentLevel: 5 as const,
      phase: "simulation" as const,
      completedLevels: [0 as const, 1 as const, 2 as const, 3 as const, 4 as const],
    };
    const mocks = mockGameActions({ actor: buildAdminActor(), journey });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({
      action: "set-phase",
      levelId: 2,
      phase: "briefing",
    });

    expect(result).toMatchObject({
      ok: true,
      journey: expect.objectContaining({ currentLevel: 2, phase: "briefing" }),
    });
    expect(mocks.saveUserJourney).toHaveBeenCalledWith(
      expect.objectContaining({ user: demoUsers[0] }),
      expect.objectContaining({ currentLevel: 2, phase: "briefing" })
    );
  });

  it("keeps an SDR restricted to the current persisted level", async () => {
    const journey = {
      ...createInitialJourney(demoUsers[1].id),
      currentLevel: 2 as const,
      phase: "simulation" as const,
    };
    const mocks = mockGameActions({ journey });
    const { setPhaseAction } = await import("@/actions/game");

    const result = await setPhaseAction({
      action: "set-phase",
      levelId: 3,
      phase: "simulation",
    });

    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining("jornada persistida"),
    });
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

    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("bloqueada") });
    expect(mocks.saveUserJourney).not.toHaveBeenCalled();
  });
});

function mockGameActions({
  actor = buildSdrActor(),
  journey = createInitialJourney(actor.user.id),
}: {
  actor?: ReturnType<typeof buildAdminActor>;
  journey?: ReturnType<typeof createInitialJourney>;
} = {}) {
  const requireActionActor = mockActionGuard(actor, "Falha ao concluir o Nível 0.");
  const getOrCreateUserJourney = vi.fn().mockResolvedValue(journey);
  const completeLevelZero = vi.fn().mockResolvedValue({ mode: "persisted" });
  const saveUserJourney = vi.fn().mockResolvedValue({ mode: "persisted" });

  vi.doMock("@/lib/supabase/read-store", () => ({ getOrCreateUserJourney }));
  vi.doMock("@/lib/supabase/mutation-store", () => ({ completeLevelZero, saveUserJourney }));
  vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));
  return { requireActionActor, getOrCreateUserJourney, completeLevelZero, saveUserJourney };
}
