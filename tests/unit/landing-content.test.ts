import { describe, expect, it } from "vitest";
import {
  CONVERSATION_STAGES,
  CONVERSATION_MESSAGES,
  LANDING_LEVELS,
  LANDING_NAV_ITEMS,
} from "@/constants/landing";

describe("landing content contracts", () => {
  it("maps every anchor and approved progression once", () => {
    expect(LANDING_NAV_ITEMS.map(({ href }) => href)).toEqual([
      "/#como-funciona",
      "/#simulacao",
      "/#trilha",
    ]);
    expect(LANDING_LEVELS.map(({ levelId }) => levelId)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(LANDING_LEVELS.map(({ visual }) => visual))).toHaveProperty("size", 6);
    expect(CONVERSATION_STAGES.at(-1)?.visibleMessageCount).toBe(CONVERSATION_MESSAGES.length);
    expect(CONVERSATION_STAGES.every(({ visibleMessageCount }) => visibleMessageCount >= 0 && visibleMessageCount <= CONVERSATION_MESSAGES.length)).toBe(true);
  });
});
