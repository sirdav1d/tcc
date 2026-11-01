import { describe, expect, it } from "vitest";
import { ARENA_LEVEL_COUNT, LEVELS } from "@/constants/levels";

describe("LEVELS briefings", () => {
  it("defines a briefing with the expected behavior for every arena level", () => {
    for (const levelId of [1, 2, 3, 4, 5] as const) {
      const briefing = LEVELS[levelId].briefing;

      expect(briefing).not.toBeNull();
      expect(briefing?.expectedBehavior.length).toBeGreaterThan(30);
    }
  });

  it("introduces every arena level with its own purpose", () => {
    const purposes = ([1, 2, 3, 4, 5] as const).map((levelId) => LEVELS[levelId].purpose);
    expect(purposes.every((purpose) => purpose.length > 60)).toBe(true);
    expect(new Set(purposes).size).toBe(5);
    expect(ARENA_LEVEL_COUNT).toBe(5);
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
