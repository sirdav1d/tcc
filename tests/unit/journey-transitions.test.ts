import { describe, expect, it } from "vitest";
import { applyOutcomeToJourney, completeLevelZeroJourney, createInitialJourney } from "@/helpers/game/pedagogy";
import { setPhasePayloadSchema } from "@/lib/validation/simulation";
import { buildJourney, buildSimulationEvaluation } from "./support/simulation";

describe("journey transition safety", () => {
  it("requires recovery after injection loses a boss", () => {
    const result = applyOutcomeToJourney(buildJourney({ currentLevel: 1, phase: "boss" }), 1,
      buildSimulationEvaluation({ gameOver: true, promptInjectionDetected: true }));
    expect(result).toMatchObject({ phase: "simulation", recoveryWinsNeeded: 2, consecutiveSimulationWins: 0 });
    expect(result.bossFightsUnlocked[1]).toBe(false);
  });
  it("requires a simulation victory before first boss entry", () => {
    expect(createInitialJourney("user").bossFightsUnlocked[1]).toBe(false);
    expect(completeLevelZeroJourney(createInitialJourney("user")).bossFightsUnlocked[1]).toBe(false);
  });
  it("refuses phase writes without the expected persisted version", () => {
    expect(setPhasePayloadSchema.safeParse({ action: "set-phase", levelId: 1, phase: "boss" }).success).toBe(false);
  });
  it("does not count an intermediate v2 response as a recovery victory", () => {
    const journey = buildJourney({ currentLevel: 1, phase: "simulation", recoveryWinsNeeded: 2 });
    const result = applyOutcomeToJourney(journey, 1, buildSimulationEvaluation({ ruleVersion: "pedagogy-v2", telemetryVerbs: ["continued-simulation"] }));
    expect(result.recoveryWinsNeeded).toBe(2);
    expect(result.consecutiveSimulationWins).toBe(0);
  });
});

// The SQL boundary independently verifies the same transition and durable evidence.
describe("allowed SDR transitions", () => {
  it("requires warmup evidence before entering the arena", async () => {
    const { getAllowedTransitions } = await import("@/helpers/game/transitions");
    expect(getAllowedTransitions(buildJourney({ currentLevel: 1, phase: "briefing" }))).toEqual(["warmup"]);
    expect(getAllowedTransitions(buildJourney({ currentLevel: 1, phase: "warmup" }))).toEqual([]);
    expect(getAllowedTransitions(buildJourney({ currentLevel: 1, phase: "warmup", warmupCompletedLevels: [1] }))).toEqual(["simulation"]);
    expect(getAllowedTransitions(buildJourney({ currentLevel: 0 }))).toEqual([]);
  });
  it("keeps boss locked during recovery and prevents manual boss completion", async () => {
    const { getAllowedTransitions } = await import("@/helpers/game/transitions");
    const journey = buildJourney({ currentLevel: 1, phase: "simulation" });
    journey.bossFightsUnlocked[1] = true;
    expect(getAllowedTransitions(journey)).toEqual(["boss"]);
    expect(getAllowedTransitions({ ...journey, recoveryWinsNeeded: 1 })).toEqual([]);
    expect(getAllowedTransitions({ ...journey, phase: "boss" })).toEqual([]);
  });
});

it("preserves a recovery streak across nonterminal v2 turns", () => {
  const journey = buildJourney({ currentLevel: 1, phase: "simulation", recoveryWinsNeeded: 1, consecutiveSimulationWins: 1 });
  const result = applyOutcomeToJourney(journey, 1, buildSimulationEvaluation({ ruleVersion: "pedagogy-v2", telemetryVerbs: ["continued-simulation"] }));
  expect(result.recoveryWinsNeeded).toBe(1);
  expect(result.consecutiveSimulationWins).toBe(1);
});
