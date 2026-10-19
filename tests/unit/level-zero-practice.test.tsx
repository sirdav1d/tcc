import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useLevelZeroPractice } from "@/hooks/use-level-zero-practice";
import { LEVEL_ZERO_MATCHES } from "@/constants/level-zero";

describe("sequential qualification practice", () => {
  it("requires a selected, checked and correct answer before advancing", () => {
    const { result } = renderHook(() => useLevelZeroPractice(LEVEL_ZERO_MATCHES));
    act(() => { result.current.checkAnswer(); result.current.next(); result.current.previous(); });
    expect(result.current.index).toBe(0);
    expect(result.current.isChecked).toBe(false);
    act(() => result.current.updateAnswer(result.current.question.id, "authority"));
    act(() => result.current.checkAnswer());
    expect(result.current.correct).toBe(false);
    act(() => result.current.next());
    expect(result.current.index).toBe(0);
    act(() => result.current.updateAnswer(result.current.question.id, "budget"));
    expect(result.current.isChecked).toBe(false);
    act(() => result.current.next());
    expect(result.current.index).toBe(0);
    act(() => result.current.checkAnswer());
    act(() => result.current.next());
    expect(result.current.index).toBe(1);
    expect(result.current.isChecked).toBe(false);
    act(() => result.current.previous());
    expect(result.current.answers.budget).toBe("budget");
    expect(result.current.canAdvance).toBe(true);
  });

  it("completes only after all checks and invalidates only the answer that was edited", () => {
    const { result } = renderHook(() => useLevelZeroPractice(LEVEL_ZERO_MATCHES));
    for (const question of LEVEL_ZERO_MATCHES) {
      act(() => result.current.updateAnswer(question.id, question.answer));
      expect(result.current.complete).toBe(false);
      act(() => result.current.checkAnswer());
      act(() => result.current.next());
    }
    expect(result.current.index).toBe(5);
    expect(result.current.complete).toBe(true);
    act(() => result.current.previous());
    act(() => result.current.updateAnswer(result.current.question.id, ""));
    expect(result.current.complete).toBe(false);
    expect(result.current.checked.handoff).toBe(true);
    expect(result.current.checked.disc).toBe(false);
    act(() => result.current.checkAnswer());
    expect(result.current.isChecked).toBe(false);
  });
});
