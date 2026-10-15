"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { calculateInitialSnapshotAge, calculatePassiveLoss } from "@/helpers/game/clock";
import type { AttemptView } from "@/types/simulation";

const CLOCK_RENDER_INTERVAL_MS = 1_000;

export function useSimulationClock(
  attempt: AttemptView,
  synchronize: () => Promise<void>,
  locallyPaused = false
) {
  const projectionKey = `${attempt.id}:${attempt.stateVersion}:${attempt.serverNow}:${attempt.clockPaused}`;
  const [projection, setProjection] = useState({
    key: projectionKey,
    patience: attempt.patience,
  });
  const synchronizeRef = useRef(synchronize);
  const expirationRequestedFor = useRef<string | null>(null);
  const expirationKey = `${attempt.id}:${attempt.stateVersion}`;
  const snapshotAnchor = useMemo(
    () => ({
      key: projectionKey,
      initialAgeMs: calculateInitialSnapshotAge(attempt.serverNow),
    }),
    [attempt.serverNow, projectionKey]
  );
  const isPassiveClock =
    attempt.levelId === 5 &&
    attempt.phase === "boss" &&
    attempt.status === "active";

  useEffect(() => {
    synchronizeRef.current = synchronize;
  }, [synchronize]);

  useEffect(() => {
    if (!isPassiveClock || attempt.clockPaused || locallyPaused) return;

    const startedAt = performance.now();
    const appliedAtStart = calculatePassiveLoss(attempt.activeElapsedMs);
    const anchoredElapsedMs = attempt.activeElapsedMs + snapshotAnchor.initialAgeMs;
    let maximumAdditionalMs = 0;
    const updateProjection = () => {
      maximumAdditionalMs = Math.max(
        maximumAdditionalMs,
        performance.now() - startedAt
      );
      const projectedLoss =
        calculatePassiveLoss(anchoredElapsedMs + maximumAdditionalMs) -
        appliedAtStart;
      const nextPatience = Math.max(0, attempt.patience - projectedLoss);
      setProjection((current) => ({
        key: projectionKey,
        patience:
          current.key === projectionKey
            ? Math.min(current.patience, nextPatience)
            : nextPatience,
      }));
    };
    const interval = window.setInterval(updateProjection, CLOCK_RENDER_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [
    attempt.activeElapsedMs,
    attempt.clockPaused,
    attempt.patience,
    attempt.serverNow,
    attempt.stateVersion,
    isPassiveClock,
    snapshotAnchor,
    locallyPaused,
    expirationKey,
    projectionKey,
  ]);

  const patience =
    projection.key === projectionKey ? projection.patience : attempt.patience;

  useEffect(() => {
    if (
      !isPassiveClock ||
      locallyPaused ||
      patience !== 0 ||
      expirationRequestedFor.current === expirationKey
    ) return;
    expirationRequestedFor.current = expirationKey;
    void synchronizeRef.current();
  }, [expirationKey, isPassiveClock, locallyPaused, patience]);

  useEffect(() => {
    if (!isPassiveClock) return;
    const synchronizeOnFocus = () => {
      void synchronizeRef.current();
    };
    window.addEventListener("focus", synchronizeOnFocus);
    return () => window.removeEventListener("focus", synchronizeOnFocus);
  }, [attempt.id, isPassiveClock]);

  return { patience, expired: isPassiveClock && patience === 0 };
}
