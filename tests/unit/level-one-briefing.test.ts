import { expect, it } from "vitest";
import { LEVELS } from "@/constants/levels";
import { buildLevelOneBriefing } from "@/helpers/game/level-one-briefing";

const briefing = LEVELS[1].briefing!;

it("builds a different scenario from each company context", () => {
  const first = buildLevelOneBriefing(briefing, { market: "software", icpCriteria: { segments: ["B2B"], size: { label: "SDRs", minimum: 10 }, redFlags: ["não usa CRM"] } });
  const second = buildLevelOneBriefing(briefing, { market: "cosméticos", icpCriteria: { segments: ["B2C"], size: null, redFlags: [] } });
  expect(first.scenario).not.toBe(second.scenario);
  expect(first.scenario).toContain("software");
  expect(first.scenario).toContain("10");
  expect(first.scenario).toContain("SDRs");
  expect(first.scenario).toContain("não usa CRM");
  expect(second.scenario).toContain("cosméticos");
  expect(second.scenario).not.toContain("não usa CRM");
  expect(second.scenario).not.toContain("SDRs");
  expect(second.scenario).not.toContain("10");
  expect(first.example).toBe(briefing.example);
});

it("builds a different scenario for B2B, B2C and both segments", () => {
  const scenario = (segments: ("B2B" | "B2C")[]) => buildLevelOneBriefing(briefing, { market: "software", icpCriteria: { segments, size: null, redFlags: [] } }).scenario;
  expect(new Set([scenario(["B2B"]), scenario(["B2C"]), scenario(["B2B", "B2C"])]).size).toBe(3);
});

it("returns the same briefing object without ICP criteria", () => {
  expect(buildLevelOneBriefing(briefing, { market: "software", icpCriteria: null })).toBe(briefing);
});
