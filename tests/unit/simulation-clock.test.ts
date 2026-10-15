import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculateInitialSnapshotAge, calculatePassiveLoss } from "@/helpers/game/clock";
import { useSimulationClock } from "@/hooks/use-simulation-clock";
import { buildAttempt } from "./support/attempt";

describe("passive simulation clock", () => {
  it("counts only complete active intervals", () => {
    expect(calculatePassiveLoss(-1)).toBe(0);
    expect(calculatePassiveLoss(9_999)).toBe(0);
    expect(calculatePassiveLoss(10_000)).toBe(1);
    expect(calculatePassiveLoss(30_000)).toBe(3);
  });

  it("bounds the initial wall-clock age of a server snapshot", () => {
    expect(calculateInitialSnapshotAge("invalid", 10_000)).toBe(0);
    expect(calculateInitialSnapshotAge("1970-01-01T00:00:20.000Z", 10_000)).toBe(0);
    expect(calculateInitialSnapshotAge("1970-01-01T00:00:00.000Z", 10_000)).toBe(1_000);
  });

  describe("browser projection", () => {
    let monotonicNow = 0;

    beforeEach(() => {
      monotonicNow = 0;
      vi.useFakeTimers();
      vi.spyOn(performance, "now").mockImplementation(() => monotonicNow);
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("never restores patience when the browser clock regresses and synchronizes expiration once", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({
        levelId: 5,
        phase: "boss",
        patience: 3,
        activeElapsedMs: 9_000,
        clockPaused: false,
      });
      const { result } = renderHook(() => useSimulationClock(attempt, synchronize));

      monotonicNow = 1_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(2);

      monotonicNow = 500;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(2);

      monotonicNow = 21_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(0);
      expect(synchronize).toHaveBeenCalledTimes(1);

      monotonicNow = 31_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(synchronize).toHaveBeenCalledTimes(1);
    });

    it("includes response latency once when anchoring the monotonic projection", async () => {
      vi.spyOn(Date, "now").mockReturnValue(10_999);
      const attempt = buildAttempt({
        levelId: 5,
        phase: "boss",
        patience: 1,
        activeElapsedMs: 9_000,
        serverNow: "1970-01-01T00:00:10.000Z",
        clockPaused: false,
      });
      const { result } = renderHook(() =>
        useSimulationClock(attempt, vi.fn().mockResolvedValue(undefined))
      );

      monotonicNow = 1;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(0);
    });

    it("does not consume provider wait time and synchronizes from focus without sending a clock", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({
        levelId: 5,
        phase: "boss",
        patience: 3,
        activeElapsedMs: 9_000,
        clockPaused: true,
      });
      const { result } = renderHook(() => useSimulationClock(attempt, synchronize));

      monotonicNow = 60_000;
      vi.spyOn(Date, "now").mockReturnValue(9_999_999_999_999);
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(3);

      await act(async () => window.dispatchEvent(new Event("focus")));
      expect(synchronize).toHaveBeenCalledTimes(1);
      expect(synchronize).toHaveBeenCalledWith();
    });

    it("leaves levels without passive pressure unchanged", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({
        levelId: 4,
        phase: "boss",
        patience: 3,
        activeElapsedMs: 9_000,
        clockPaused: false,
      });
      const { result } = renderHook(() => useSimulationClock(attempt, synchronize));

      monotonicNow = 60_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(3);
      expect(synchronize).not.toHaveBeenCalled();
    });

    it("does not rearm automatic expiration when local pause toggles", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({
        levelId: 5,
        phase: "boss",
        patience: 1,
        activeElapsedMs: 9_999,
        clockPaused: false,
      });
      let locallyPaused = false;
      const { rerender, result } = renderHook(() =>
        useSimulationClock(attempt, synchronize, locallyPaused)
      );

      monotonicNow = 1_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      monotonicNow = 21_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(result.current.patience).toBe(0);
      expect(synchronize).toHaveBeenCalledTimes(1);

      locallyPaused = true;
      rerender();
      locallyPaused = false;
      rerender();
      monotonicNow = 22_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(synchronize).toHaveBeenCalledTimes(1);

      await act(async () => window.dispatchEvent(new Event("focus")));
      expect(synchronize).toHaveBeenCalledTimes(2);
      monotonicNow = 23_000;
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(synchronize).toHaveBeenCalledTimes(2);
    });
  });
});
