import { describe, expect, it } from "vitest";
import { getSimulationOutcome } from "@/helpers/simulation/outcome";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";

describe("simulation outcome authority", () => {
  it.each([0, 100])("keeps an active attempt open regardless of patience %i", (patience) => {
    expect(getSimulationOutcome(buildAttempt({ patience }), buildJourney())).toBeNull();
  });

  it.each(["simulation", "boss"] as const)("never treats an abandoned %s as a win or loss", (phase) => {
    const outcome = getSimulationOutcome(buildAttempt({ status: "abandoned", phase, patience: 0 }), buildJourney({ completedLevels: [4], currentLevel: 5 }));
    expect(outcome).toMatchObject({ kind: "abandoned", bossUnlocked: false, nextLevel: null, recovery: null });
  });

  it.each([
    { phase: "simulation", kind: "loss" },
    { phase: "boss", kind: "boss_loss" },
  ] as const)("uses the confirmed game_over state for $phase", ({ phase, kind }) => {
    const outcome = getSimulationOutcome(buildAttempt({ status: "game_over", phase, patience: 100 }), buildJourney({ recoveryWinsNeeded: 2, consecutiveSimulationWins: 0 }));
    expect(outcome).toMatchObject({ kind, nextLevel: null, recovery: { wins: 0, required: 2, remaining: 2 } });
  });

  it("only reports an unlocked challenge when the journey confirms it", () => {
    const attempt = buildAttempt({ status: "completed", patience: 0 });
    expect(getSimulationOutcome(attempt, buildJourney({ currentLevel: 5 }))).toMatchObject({ kind: "won", bossUnlocked: false, nextLevel: null });
    expect(getSimulationOutcome(attempt, buildJourney({ currentLevel: 4, phase: "simulation", bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: true, 5: false } }))).toMatchObject({ kind: "won", bossUnlocked: true });
  });

  it.each([
    { currentLevel: 5, phase: "simulation" },
    { currentLevel: 4, phase: "briefing" },
    { currentLevel: 4, phase: "boss" },
  ] as const)("does not send a delayed completed simulation into the challenge at $currentLevel/$phase", ({ currentLevel, phase }) => {
    const journey = buildJourney({ currentLevel, phase, bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: true, 5: true } });
    expect(getSimulationOutcome(buildAttempt({ status: "completed" }), journey)).toMatchObject({ kind: "won", bossUnlocked: false, nextLevel: null });
  });

  it("preserves the recovery requirement after a completed simulation", () => {
    expect(getSimulationOutcome(buildAttempt({ status: "completed" }), buildJourney({ recoveryWinsNeeded: 1, consecutiveSimulationWins: 1, bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: true, 5: false } }))).toMatchObject({
      kind: "recovery", bossUnlocked: false, nextLevel: null, recovery: { wins: 1, required: 2, remaining: 1 },
    });
  });

  it("does not invent level completion even when the journey is ahead", () => {
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss" }), buildJourney({ currentLevel: 5, completedLevels: [1, 2, 3] }))).toMatchObject({
      kind: "attempt_complete", nextLevel: null,
    });
  });

  it.each([
    { currentLevel: 4, nextLevel: null },
    { currentLevel: 5, nextLevel: 5 },
  ] as const)("only exposes the confirmed next level with currentLevel $currentLevel", ({ currentLevel, nextLevel }) => {
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss" }), buildJourney({ currentLevel, completedLevels: [4] }))).toMatchObject({
      kind: "level_complete", nextLevel,
    });
  });

  it("requires both the final boss and its completion record for track completion", () => {
    const journey = buildJourney({ currentLevel: 5, completedLevels: [5] });
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss", levelId: 5 }), journey)).toMatchObject({ kind: "track_complete", nextLevel: null });
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "simulation", levelId: 5 }), journey)?.kind).toBe("won");
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss", levelId: 4 }), buildJourney({ currentLevel: 5, completedLevels: [4, 5] }))?.kind).toBe("level_complete");
    expect(getSimulationOutcome(buildAttempt({ status: "completed", phase: "boss", levelId: 5 }), buildJourney({ currentLevel: 5 }))?.kind).toBe("attempt_complete");
  });
});
