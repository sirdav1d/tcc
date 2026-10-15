import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { completeLevelZeroAction } from "@/actions/game";
import { useLevelZeroProgress } from "@/hooks/use-level-zero-progress";
import { createInitialJourney, completeLevelZeroJourney } from "@/helpers/game/pedagogy";
import { levelZeroEvidence } from "./support/level-zero";
import type { LevelZeroLeadDraft } from "@/types/level-zero";

vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: vi.fn(() => new Promise(() => {})) }));
vi.mock("@/actions/game", () => ({ completeLevelZeroAction: vi.fn() }));
const completeMock = vi.mocked(completeLevelZeroAction);
const completedJourney = completeLevelZeroJourney(createInitialJourney("user-1"));
afterEach(() => vi.clearAllMocks());

describe("useLevelZeroProgress", () => {
  it("ignores unknown cards and does not count repeat reviews as new learning", () => {
    const { result } = renderHook(() => useLevelZeroProgress(vi.fn()));
    act(() => {
      for (const id of ["unknown", "budget", "budget"]) result.current.toggleMethodologyCard(id);
    });
    expect(result.current.allMethodologyCardsReviewed).toBe(false);
    expect(result.current.flippedMethodologyCards).toEqual({ budget: false });
    act(() => {
      for (const id of ["authority", "need", "timing"]) result.current.toggleMethodologyCard(id);
    });
    expect(result.current.allMethodologyCardsReviewed).toBe(true);
    expect(result.current.canComplete).toBe(false);
    act(() => result.current.openCompletionStep());
    expect(result.current.step).not.toBe("completion");
  });

  it("blocks card-only completion, then sends actual evidence and advances only after persistence", async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useLevelZeroProgress(onComplete));
    reviewAllCards(result.current);
    expect(result.current.canComplete).toBe(false);
    act(() => result.current.complete());
    expect(completeMock).not.toHaveBeenCalled();

    act(() => fillPractice(result.current));
    expect(result.current.canComplete).toBe(false);
    checkPractice(result);
    expect(result.current.canComplete).toBe(true);
    completeMock.mockResolvedValue({ ok: true, journey: completedJourney, alreadyCompleted: true });
    act(() => result.current.complete());
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(completedJourney));
    expect(completeMock).toHaveBeenCalledWith({
      action: "complete-level-zero", sessionId: expect.any(String), ...levelZeroEvidence,
    });
    expect(completeMock.mock.calls[0][0]).not.toHaveProperty("matchScore");
  });

  it("keeps the same completion identifier and allows retry after persistence failure", async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useLevelZeroProgress(onComplete));
    reviewAllCards(result.current);
    act(() => fillPractice(result.current));
    checkPractice(result);
    completeMock.mockResolvedValueOnce({ ok: false, error: "unavailable" });
    act(() => result.current.complete());
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(onComplete).not.toHaveBeenCalled();
    completeMock.mockResolvedValueOnce({ ok: true, journey: completedJourney, alreadyCompleted: true });
    act(() => result.current.complete());
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(completeMock.mock.calls[1][0]).toEqual(completeMock.mock.calls[0][0]);
  });
});

function fillPractice(progress: ReturnType<typeof useLevelZeroProgress>) {
  for (const [id, value] of Object.entries(levelZeroEvidence.answers)) progress.practice.updateAnswer(id, value);
  for (const [field, value] of Object.entries(levelZeroEvidence.leadDraft)) {
    progress.updateLeadDraft(field as keyof LevelZeroLeadDraft, value);
  }
}

function reviewAllCards(progress: ReturnType<typeof useLevelZeroProgress>) {
  act(() => {
    levelZeroEvidence.reviewedDiscCards.forEach(progress.toggleDiscCard);
    levelZeroEvidence.reviewedMethodologyCards.forEach(progress.toggleMethodologyCard);
  });
}

function checkPractice(result: { current: ReturnType<typeof useLevelZeroProgress> }) {
  for (let index = 0; index < result.current.questions.length; index += 1) {
    act(() => result.current.practice.checkAnswer());
    act(() => result.current.practice.next());
  }
}
