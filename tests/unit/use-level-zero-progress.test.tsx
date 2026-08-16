import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { completeLevelZeroAction } from "@/actions/game";
import { LEVEL_ZERO_FLASHCARDS, LEVEL_ZERO_MATCHES } from "@/helpers/game/level-zero";
import { useLevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { UserJourney } from "@/types/domain";

vi.mock("@/actions/game", () => ({
  completeLevelZeroAction: vi.fn(),
}));

const completeLevelZeroActionMock = vi.mocked(completeLevelZeroAction);

const completedJourney: UserJourney = {
  id: "journey-1",
  userId: "user-1",
  currentLevel: 1,
  phase: "briefing",
  bossFightsUnlocked: { 0: false, 1: false, 2: false, 3: false, 4: false, 5: false },
  recoveryWinsNeeded: 0,
  consecutiveSimulationWins: 0,
  completedLevels: [0],
};

afterEach(() => {
  completeLevelZeroActionMock.mockReset();
  vi.unstubAllGlobals();
});

describe("useLevelZeroProgress", () => {
  it("records each methodology card once and only completes that review after every card", () => {
    const { result } = renderHook(() => useLevelZeroProgress(vi.fn()));

    act(() => {
      result.current.toggleMethodologyCard(result.current.methodologyCards[0].id);
      result.current.toggleMethodologyCard(result.current.methodologyCards[0].id);
    });

    expect(result.current.allMethodologyCardsReviewed).toBe(false);
    expect(Object.keys(result.current.flippedMethodologyCards)).toEqual([
      result.current.methodologyCards[0].id,
    ]);
    expect(result.current.flippedMethodologyCards[result.current.methodologyCards[0].id]).toBe(false);

    act(() => {
      result.current.methodologyCards.slice(1).forEach((card) => {
        result.current.toggleMethodologyCard(card.id);
      });
    });

    expect(result.current.allMethodologyCardsReviewed).toBe(true);
    expect(new Set(result.current.methodologyCards.map((card) => card.id)).size).toBe(
      result.current.methodologyCards.length
    );
  });

  it("requires every flashcard review before completion can be requested", async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useLevelZeroProgress(onComplete));

    act(() => {
      result.current.complete();
      LEVEL_ZERO_FLASHCARDS.slice(0, -1).forEach((card) => {
        result.current.toggleDiscCard(card.id);
      });
    });

    expect(completeLevelZeroActionMock).not.toHaveBeenCalled();
    expect(result.current.allFlashcardsReviewed).toBe(false);
    expect(result.current.canComplete).toBe(false);

    act(() => {
      result.current.toggleDiscCard(LEVEL_ZERO_FLASHCARDS.at(-1)!.id);
      result.current.methodologyCards.forEach((card) => {
        result.current.toggleMethodologyCard(card.id);
      });
    });

    expect(result.current.allFlashcardsReviewed).toBe(true);
    expect(result.current.canComplete).toBe(true);

    completeLevelZeroActionMock.mockResolvedValue({
      ok: true,
      journey: completedJourney,
      telemetry: [],
      persistence: { mode: "demo" },
    });
    vi.stubGlobal("crypto", { randomUUID: () => "session-1" });

    act(() => {
      result.current.complete();
    });

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledWith(completedJourney);
    });
    expect(completeLevelZeroActionMock).toHaveBeenCalledWith({
      action: "complete-level-zero",
      sessionId: "session-1",
      flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
      matchScore: LEVEL_ZERO_MATCHES.length,
    });
  });

  it("does not complete the journey when the completion action fails", async () => {
    const onComplete = vi.fn();
    completeLevelZeroActionMock.mockResolvedValue({ ok: false, error: "failed" });
    const { result } = renderHook(() => useLevelZeroProgress(onComplete));

    act(() => {
      LEVEL_ZERO_FLASHCARDS.forEach((card) => result.current.toggleDiscCard(card.id));
      result.current.methodologyCards.forEach((card) => {
        result.current.toggleMethodologyCard(card.id);
      });
    });

    act(() => {
      result.current.complete();
    });

    await waitFor(() => {
      expect(completeLevelZeroActionMock).toHaveBeenCalledTimes(1);
    });
    expect(onComplete).not.toHaveBeenCalled();
  });
});
