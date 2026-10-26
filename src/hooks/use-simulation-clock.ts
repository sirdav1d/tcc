"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { calculateInitialSnapshotAge, calculateRemainingMs } from "@/helpers/game/clock";
import type { AttemptView } from "@/types/simulation";

const CLOCK_RENDER_INTERVAL_MS = 1_000;

export function useSimulationClock(
  attempt: AttemptView,
  synchronize: () => Promise<void>,
  locallyPaused = false
) {
  const projectionKey = `${attempt.id}:${attempt.stateVersion}:${attempt.serverNow}:${attempt.clockPaused}`;
  const attemptRemainingMs = calculateRemainingMs(
    attempt.bossTimeLimitMs,
    attempt.activeElapsedMs
  );
  const [projection, setProjection] = useState({
    key: projectionKey,
    remainingMs: attemptRemainingMs,
  });
  const synchronizeRef = useRef(synchronize);
  // One expiry sync per server snapshot: a still-active answer brings a new snapshot and rearms it.
  const expirationRequestedFor = useRef<string | null>(null);
  // Active time already projected for this snapshot, so a local pause resumes instead of restarting.
  const projectedElapsed = useRef({ key: "", elapsedMs: 0 });
  const snapshotAnchor = useMemo(
    () => ({
      key: projectionKey,
      initialAgeMs: calculateInitialSnapshotAge(attempt.serverNow),
    }),
    [attempt.serverNow, projectionKey]
  );
  const isChallengeClock = attempt.phase === "boss" && attempt.status === "active";

  useEffect(() => {
    synchronizeRef.current = synchronize;
  }, [synchronize]);

  useEffect(() => {
    if (!isChallengeClock || attempt.clockPaused || locallyPaused) return;

    const startedAt = performance.now();
    const resumedElapsedMs = projectedElapsed.current.key === projectionKey
      ? projectedElapsed.current.elapsedMs
      : attempt.activeElapsedMs + snapshotAnchor.initialAgeMs;
    let maximumAdditionalMs = 0;
    const advanceProjection = () => {
      maximumAdditionalMs = Math.max(
        maximumAdditionalMs,
        performance.now() - startedAt
      );
      projectedElapsed.current = {
        key: projectionKey,
        elapsedMs: resumedElapsedMs + maximumAdditionalMs,
      };
      return projectedElapsed.current.elapsedMs;
    };
    const updateProjection = () => {
      setProjection({
        key: projectionKey,
        remainingMs: calculateRemainingMs(attempt.bossTimeLimitMs, advanceProjection()),
      });
    };
    const interval = window.setInterval(updateProjection, CLOCK_RENDER_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
      advanceProjection();
    };
  }, [
    attempt.activeElapsedMs,
    attempt.bossTimeLimitMs,
    attempt.clockPaused,
    attempt.serverNow,
    attempt.stateVersion,
    isChallengeClock,
    snapshotAnchor,
    locallyPaused,
    projectionKey,
  ]);

  const remainingMs =
    projection.key === projectionKey ? projection.remainingMs : attemptRemainingMs;
  const expired = isChallengeClock && remainingMs === 0;

  useEffect(() => {
    if (
      !expired ||
      locallyPaused ||
      expirationRequestedFor.current === projectionKey
    ) return;
    expirationRequestedFor.current = projectionKey;
    void synchronizeRef.current();
  }, [expired, locallyPaused, projectionKey]);

  useEffect(() => {
    if (!isChallengeClock) return;
    const synchronizeOnFocus = () => {
      void synchronizeRef.current();
    };
    window.addEventListener("focus", synchronizeOnFocus);
    return () => window.removeEventListener("focus", synchronizeOnFocus);
  }, [attempt.id, isChallengeClock]);

  return { remainingMs: isChallengeClock ? remainingMs : null, expired };
}
