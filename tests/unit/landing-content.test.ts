import { describe, expect, it } from "vitest";
import {
  CONVERSATION_STAGES,
  CONVERSATION_MESSAGES,
  LANDING_LEVELS,
  LANDING_NAV_ITEMS,
  LANDING_PROCESS_STEPS,
} from "@/constants/landing";

describe("landing content contracts", () => {
  it("maps every anchor and approved progression once", () => {
    expect(LANDING_NAV_ITEMS.map(({ href }) => href)).toEqual([
      "/#como-funciona",
      "/#simulacao",
      "/#trilha",
    ]);
    expect(LANDING_PROCESS_STEPS).toHaveLength(4);
    expect(LANDING_LEVELS.map(({ levelId }) => levelId)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(LANDING_LEVELS.map(({ visual }) => visual))).toHaveProperty("size", 6);
    expect(CONVERSATION_MESSAGES).toHaveLength(3);
    expect(CONVERSATION_STAGES.at(-1)?.visibleMessageCount).toBe(3);
  });
});
