import { describe, expect, it } from "vitest";
import { buildGaps } from "@/helpers/analytics/gaps";
import type { AssessmentEvent } from "@/types/analytics";
const event: AssessmentEvent = { sessionId: "s1", turnId: "t1", levelId: 5, ruleVersion: "pedagogy-v2", applicableCriteria: ["n5.handoff-complete"], failureCodes: [], success: true, technique: "fechamento", terminalOutcome: "won" };
describe("assessment gaps", () => {
  it("does not turn successful closing or pending evidence into a failure", () => {
    expect(buildGaps([event, { ...event, sessionId: "s2", success: false, terminalOutcome: "active", failureCodes: ["missing:n5.handoff-complete"] }]).every((gap) => gap.value === 0)).toBe(true);
  });
  it("counts sessions, deduplicates turns and uses applicable sessions as the denominator", () => {
    const failed = { ...event, success: false, terminalOutcome: "lost" as const, failureCodes: ["missing:n5.handoff-complete"] };
    const gaps = buildGaps([failed, failed, { ...failed, turnId: "t2" }, { ...event, sessionId: "s2" }, { ...event, sessionId: "s3", applicableCriteria: ["n5.risk-checked"] }]);
    expect(gaps.find((gap) => gap.code === "n5.handoff-complete")).toMatchObject({ value: 50, numerator: 1, denominator: 2 });
  });
  it("counts explicit violations before termination but excludes legacy rubrics", () => {
    const gaps = buildGaps([{ ...event, terminalOutcome: "active", failureCodes: ["violated:automatic-discount"] }, { ...event, ruleVersion: "legacy", sessionId: "s2" }]);
    expect(gaps.find((gap) => gap.code === "automatic-discount")).toMatchObject({ value: 100, denominator: 1 });
  });
});
