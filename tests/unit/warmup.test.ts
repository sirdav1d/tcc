import { describe, expect, it } from "vitest";
import { gradeWarmup } from "@/helpers/game/warmup";
import { WARMUPS } from "@/constants/warmups";

const answers:Record<string,string>[] = [
  { "n1-fit": "investigate", "n1-flag": "exclude", "n1-decision": "disqualify" },
  { "n2-request": "investigate", "n2-question": "usage", "n2-diagnosis": "grounded" },
  { "n3-welcome": "acknowledge", "n3-reason": "open", "n3-answer": "solves" },
  { "n4-profile": "disqualify", "n4-problem": "investigate", "n4-offer": "recall" },
  { "n5-crm": "uncertain", "n5-authority": "validate", "n5-handoff": "complete" },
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
  it.each([4, 5] as const)("never lets the size of an option of N%i give the answer away", (level) => {
    for (const { id, options } of WARMUPS[level]) {
      const sizes = options.map(({ label }) => label.length);
      const right = options.find((option) => option.id === answers[level - 1][id])!.label.length;
      expect(right).toBeLessThan(Math.max(...sizes));
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(12);
    }
  });
  it.each([4, 5] as const)("never lets the first word of an option of N%i give the answer away", (level) => {
    for (const { options } of WARMUPS[level]) expect([1, options.length]).toContain(new Set(options.map(({ label }) => /^\p{L}+/u.exec(label)![0])).size);
  });
  it("rejects N0 and unknown levels", () => {
    expect(gradeWarmup(0, {}).complete).toBe(false);
    expect(gradeWarmup(6, {}).complete).toBe(false);
  });
});
