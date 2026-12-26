import { describe, expect, it } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { drawLeadMismatch, drawRequestFits, drawPainPoint, createPedagogyScenario } from "@/helpers/game/scenarios";
import { SIMULATION_WINS_TO_UNLOCK } from "@/constants/game";

const journeyAt = (wins: number) => ({ id: "journey-a", consecutiveSimulationWins: wins, recoveryWinsNeeded: 0 });
const drawDeck = (draw: (wins: number) => boolean, size: number) => Array.from({ length: size }, (_, wins) => draw(wins));

describe("level two request draw", () => {
  it("unlocks the level two challenge after four wins", () => {
    expect(SIMULATION_WINS_TO_UNLOCK[2]).toBe(4);
  });

  it("gives two right requests and two wrong ones in each group of four wins", () => {
    for (const deck of [0, 1, 2]) {
      const fits = drawDeck((wins) => drawRequestFits({ seed: "lead-a", phase: "simulation", journey: journeyAt(deck * 4 + wins) }), 4);
      expect(fits.filter(Boolean)).toHaveLength(2);
    }
  });

  it("keeps the level one mismatch draw unchanged when no level is given", () => {
    const journey = journeyAt(3);
    expect(drawLeadMismatch({ seed: "lead-a", phase: "simulation", journey })).toBe(drawLeadMismatch({ seed: "lead-a", phase: "simulation", journey, levelId: 1 }));
  });

  it("draws the challenge request at random over the seed", () => {
    const values = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((seed) => drawRequestFits({ seed, phase: "boss", journey: journeyAt(0) })));
    expect(values.size).toBe(2);
  });
});

describe("level two scenario", () => {
  it("keeps the need out of the scenario context", () => {
    const scenario = createPedagogyScenario({ seed: "lead-a", levelId: 2, phase: "simulation", tenantConfig: demoTenantConfig,
      createdAt: "2026-09-07T12:00:00Z", contact: { name: "Ana", role: "Head" }, qualifiedLead: { segment: "B2B" } });
    expect(scenario.context.need).toBeUndefined();
    expect(scenario.segment).toBe("B2B");
    expect(scenario.diagnosis).toBeUndefined();
  });

  it("draws a pain from the tenant pains", () => {
    expect(demoTenantConfig.productPainPoints).toContain(drawPainPoint({ journey: journeyAt(0), painPoints: demoTenantConfig.productPainPoints }));
  });
});
