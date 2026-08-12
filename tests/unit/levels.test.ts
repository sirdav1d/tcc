import { describe, expect, it } from "vitest";
import { LEVELS } from "@/helpers/game/levels";

describe("LEVELS briefings", () => {
  it("defines a concrete seller and lead example for every arena level", () => {
    for (const levelId of [1, 2, 3, 4, 5] as const) {
      const briefing = LEVELS[levelId].briefing;

      expect(briefing).not.toBeNull();
      expect(briefing?.scenario.length).toBeGreaterThan(30);
      expect(briefing?.example.seller.length).toBeGreaterThan(20);
      expect(briefing?.example.lead.length).toBeGreaterThan(20);
      expect(briefing?.expectedBehavior.length).toBeGreaterThan(30);
    }
  });

  it("keeps CRM requirements centralized in the level definitions", () => {
    expect([1, 2, 3].map((id) => LEVELS[id as 1 | 2 | 3].crmRequired)).toEqual([
      false,
      false,
      false,
    ]);
    expect([4, 5].map((id) => LEVELS[id as 4 | 5].crmRequired)).toEqual([
      true,
      true,
    ]);
  });
});
