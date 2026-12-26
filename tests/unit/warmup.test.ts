import { describe, expect, it } from "vitest";
import { gradeWarmup } from "@/helpers/game/warmup";
import { WARMUPS } from "@/constants/warmups";

const answers:Record<string,string>[] = [
  { "n1-fit": "investigate", "n1-flag": "exclude", "n1-decision": "disqualify" },
  { "n2-request": "investigate", "n2-question": "usage", "n2-diagnosis": "grounded" },
  { "n3-type": "cause", "n3-welcome": "acknowledge", "n3-isolate": "isolate" },
  { "n4-priority": "uncertain", "n4-authority": "validate", "n4-bant": "all" },
  { "n5-signal": "specific", "n5-handoff": "complete", "n5-urgency": "legitimate" },
];
describe("deterministic warmup", () => {
  it.each([1,2,3,4,5] as const)("grades three objectives of N%i without accepting another level", (level) => {
    expect(WARMUPS[level]).toHaveLength(3);
    expect(gradeWarmup(level, answers[level-1])).toEqual({ complete:true, incorrectIds:[] });
    expect(gradeWarmup(level, answers[level === 5 ? 0 : level]).complete).toBe(false);
    expect(gradeWarmup(level, {})).toEqual({ complete:false, incorrectIds: WARMUPS[level].map(q=>q.id) });
    expect(gradeWarmup(level, {...answers[level-1], forged:"correct"}).complete).toBe(false);
    for(const question of WARMUPS[level]) {
      expect(gradeWarmup(level, {...answers[level-1],[question.id]:"invalid"}).incorrectIds).toContain(question.id);
    }
  });
  it("rejects N0 and unknown levels", () => {
    expect(gradeWarmup(0, {}).complete).toBe(false);
    expect(gradeWarmup(6, {}).complete).toBe(false);
  });
});
