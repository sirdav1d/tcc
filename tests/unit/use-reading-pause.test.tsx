import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEVEL_ONE_READING_PAUSE_MS } from "@/constants/game";
import { useReadingPause } from "@/hooks/use-reading-pause";
import { buildAttempt } from "./support/attempt";
import type { AttemptView } from "@/types/simulation";

const active = buildAttempt({ levelId: 1 });
const setup = (initial: AttemptView) => renderHook(({ attempt }) => useReadingPause(attempt), { initialProps: { attempt: initial } });

describe("pause to read the last message", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each(["completed", "game_over"] as const)("pauses when the player ends the attempt as %s, then releases the result", (status) => {
    const { result, rerender } = setup(active);
    expect(result.current[0]).toBe(false);
    rerender({ attempt: { ...active, status } });
    expect(result.current[0]).toBe(true);
    act(() => { vi.advanceTimersByTime(LEVEL_ONE_READING_PAUSE_MS - 1); });
    expect(result.current[0]).toBe(true);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current[0]).toBe(false);
  });
  it.each<[string, Partial<AttemptView>, Partial<AttemptView>]>([
    ["the page opened on a finished attempt", { status: "completed" }, { status: "completed" }],
    ["time ran out", {}, { status: "game_over", terminationReason: "time_expired" }],
    ["the attempt was abandoned", {}, { status: "abandoned" }],
    ["another attempt took its place", {}, { id: "other", status: "completed" }],
    ["it is another level", { levelId: 2 }, { levelId: 2, status: "completed" }],
  ])("does not pause when %s", (_name, before, after) => {
    const { result, rerender } = setup({ ...active, ...before });
    rerender({ attempt: { ...active, ...after } });
    expect(result.current[0]).toBe(false);
  });
  it.each([3, 4] as const)("at level %i it waits for the player, however long the reading takes", (levelId) => {
    const negotiation = { ...active, levelId };
    const { result, rerender } = setup(negotiation);
    rerender({ attempt: { ...negotiation, status: "completed" } });
    act(() => { vi.advanceTimersByTime(LEVEL_ONE_READING_PAUSE_MS * 100); });
    expect(result.current[0]).toBe(true);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
  });
  it("lets the player finish the pause", () => {
    const { result, rerender } = setup(active);
    rerender({ attempt: { ...active, status: "completed" } });
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
  });
});
