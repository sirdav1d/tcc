import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculateInitialSnapshotAge, calculateRemainingMs } from "@/helpers/game/clock";
import { useSimulationClock } from "@/hooks/use-simulation-clock";
import { buildAttempt } from "./support/attempt";

const LIMIT_MS = 480_000;

describe("simulation clock", () => {
  it("calculateRemainingMs subtracts active time and never goes below zero", () => {
    expect(calculateRemainingMs(LIMIT_MS, 0)).toBe(LIMIT_MS);
    expect(calculateRemainingMs(LIMIT_MS, 100_000)).toBe(380_000);
    expect(calculateRemainingMs(LIMIT_MS, LIMIT_MS)).toBe(0);
    expect(calculateRemainingMs(LIMIT_MS, LIMIT_MS + 1)).toBe(0);
  });

  it("treats non-finite or negative elapsed time as no time spent", () => {
    expect(calculateRemainingMs(LIMIT_MS, Number.NaN)).toBe(LIMIT_MS);
    expect(calculateRemainingMs(LIMIT_MS, Number.POSITIVE_INFINITY)).toBe(LIMIT_MS);
    expect(calculateRemainingMs(LIMIT_MS, -5_000)).toBe(LIMIT_MS);
  });

  it("bounds the initial wall-clock age of a server snapshot", () => {
    expect(calculateInitialSnapshotAge("invalid", 10_000)).toBe(0);
    expect(calculateInitialSnapshotAge("1970-01-01T00:00:20.000Z", 10_000)).toBe(0);
    expect(calculateInitialSnapshotAge("1970-01-01T00:00:00.000Z", 10_000)).toBe(1_000);
  });

  describe("browser projection", () => {
    const serverNow = "2026-09-07T20:00:00.000Z";
    let monotonicNow = 0;

    beforeEach(() => {
      monotonicNow = 0;
      vi.useFakeTimers();
      vi.setSystemTime(Date.parse(serverNow));
      vi.spyOn(performance, "now").mockImplementation(() => monotonicNow);
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    async function tickTo(elapsedMs: number) {
      monotonicNow = elapsedMs;
      await act(async () => vi.advanceTimersByTime(1_000));
    }

    it.each([1, 4, 5] as const)("counts down during an active boss attempt of level %i", async (levelId) => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({ levelId, phase: "boss", activeElapsedMs: 60_000, serverNow });
      const { result } = renderHook(() => useSimulationClock(attempt, synchronize));

      expect(result.current).toEqual({ remainingMs: 420_000, expired: false });
      await tickTo(1_000);
      expect(result.current.remainingMs).toBe(419_000);
      await tickTo(3_000);
      expect(result.current.remainingMs).toBe(417_000);
      expect(synchronize).not.toHaveBeenCalled();
    });

    it("counts down only during an active boss attempt", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const simulation = buildAttempt({ phase: "simulation", activeElapsedMs: LIMIT_MS, serverNow });
      const simulationClock = renderHook(() => useSimulationClock(simulation, synchronize));
      const finishedBoss = buildAttempt({ phase: "boss", status: "game_over", activeElapsedMs: LIMIT_MS, serverNow });
      const finishedClock = renderHook(() => useSimulationClock(finishedBoss, synchronize));

      await tickTo(10_000);
      await act(async () => window.dispatchEvent(new Event("focus")));

      expect(simulationClock.result.current).toEqual({ remainingMs: null, expired: false });
      expect(finishedClock.result.current).toEqual({ remainingMs: null, expired: false });
      expect(synchronize).not.toHaveBeenCalled();
    });

    it.each([
      { clockPaused: true, locallyPaused: false },
      { clockPaused: false, locallyPaused: true },
    ])("does not count down while the clock is paused %j", async ({ clockPaused, locallyPaused }) => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: 100_000, clockPaused, serverNow });
      const { result } = renderHook(() => useSimulationClock(attempt, synchronize, locallyPaused));

      await tickTo(60_000);

      expect(result.current).toEqual({ remainingMs: 380_000, expired: false });
      expect(synchronize).not.toHaveBeenCalled();
    });

    it("never restores time when the browser clock regresses", async () => {
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: 60_000, serverNow });
      const { result } = renderHook(() => useSimulationClock(attempt, vi.fn().mockResolvedValue(undefined)));

      await tickTo(5_000);
      expect(result.current.remainingMs).toBe(415_000);
      await tickTo(500);
      expect(result.current.remainingMs).toBe(415_000);
    });

    it("includes response latency once when anchoring the monotonic projection", async () => {
      vi.setSystemTime(Date.parse(serverNow) + 999);
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: LIMIT_MS - 1_000, serverNow });
      const { result } = renderHook(() => useSimulationClock(attempt, vi.fn().mockResolvedValue(undefined)));

      await tickTo(1);

      expect(result.current).toEqual({ remainingMs: 0, expired: true });
    });

    it("synchronizes once when the countdown reaches zero", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: LIMIT_MS - 2_000, serverNow });
      const { result } = renderHook(() => useSimulationClock(attempt, synchronize));

      await tickTo(1_000);
      expect(result.current).toEqual({ remainingMs: 1_000, expired: false });
      expect(synchronize).not.toHaveBeenCalled();

      await tickTo(2_000);
      expect(result.current).toEqual({ remainingMs: 0, expired: true });
      expect(synchronize).toHaveBeenCalledTimes(1);

      await tickTo(3_000);
      expect(synchronize).toHaveBeenCalledTimes(1);
    });

    it("synchronizes again when an early sync returns the attempt still active", async () => {
      let attempt = buildAttempt({ phase: "boss", activeElapsedMs: LIMIT_MS - 1_000, serverNow });
      let finishSync = () => {};
      const synchronize = vi.fn(() => new Promise<void>((resolve) => { finishSync = resolve; }));
      const { rerender, result } = renderHook(() => useSimulationClock(attempt, synchronize));

      await tickTo(1_000);
      expect(result.current).toEqual({ remainingMs: 0, expired: true });
      expect(synchronize).toHaveBeenCalledTimes(1);
      await tickTo(2_000);
      await tickTo(3_000);
      expect(synchronize).toHaveBeenCalledTimes(1);

      const responseNow = "2026-09-07T20:00:03.000Z";
      vi.setSystemTime(Date.parse(responseNow));
      attempt = buildAttempt({ phase: "boss", activeElapsedMs: LIMIT_MS - 500, serverNow: responseNow });
      await act(async () => finishSync());
      rerender();
      expect(result.current).toEqual({ remainingMs: 500, expired: false });

      await tickTo(4_000);
      expect(result.current).toEqual({ remainingMs: 0, expired: true });
      expect(synchronize).toHaveBeenCalledTimes(2);
    });

    it("resumes the projection after a local pause that returns no new snapshot", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: 0, serverNow });
      let locallyPaused = false;
      const { rerender, result } = renderHook(() => useSimulationClock(attempt, synchronize, locallyPaused));

      await tickTo(60_000);
      expect(result.current.remainingMs).toBe(LIMIT_MS - 60_000);

      locallyPaused = true;
      rerender();
      await tickTo(70_000);
      expect(result.current.remainingMs).toBe(LIMIT_MS - 60_000);

      locallyPaused = false;
      rerender();
      await tickTo(100_000);
      expect(result.current).toEqual({ remainingMs: LIMIT_MS - 90_000, expired: false });
      expect(synchronize).not.toHaveBeenCalled();
    });

    it("synchronizes on window focus during a boss attempt", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: 9_000, clockPaused: true, serverNow });
      renderHook(() => useSimulationClock(attempt, synchronize));

      await act(async () => window.dispatchEvent(new Event("focus")));

      expect(synchronize).toHaveBeenCalledTimes(1);
      expect(synchronize).toHaveBeenCalledWith();
    });

    it("does not rearm automatic expiration when local pause toggles", async () => {
      const synchronize = vi.fn().mockResolvedValue(undefined);
      const attempt = buildAttempt({ phase: "boss", activeElapsedMs: LIMIT_MS - 1_999, serverNow });
      let locallyPaused = false;
      const { rerender, result } = renderHook(() => useSimulationClock(attempt, synchronize, locallyPaused));

      await tickTo(1_000);
      await tickTo(2_000);
      expect(result.current.remainingMs).toBe(0);
      expect(synchronize).toHaveBeenCalledTimes(1);

      locallyPaused = true;
      rerender();
      locallyPaused = false;
      rerender();
      await tickTo(3_000);
      expect(synchronize).toHaveBeenCalledTimes(1);

      await act(async () => window.dispatchEvent(new Event("focus")));
      expect(synchronize).toHaveBeenCalledTimes(2);
      await tickTo(4_000);
      expect(synchronize).toHaveBeenCalledTimes(2);
    });
  });
});
