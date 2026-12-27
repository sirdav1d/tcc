"use client";

import { useEffect, useState } from "react";
import { LEVEL_ONE_READING_PAUSE_MS } from "@/constants/game";
import type { AttemptView } from "@/types/simulation";

type PausableAttempt = Pick<AttemptView, "id" | "levelId" | "status" | "terminationReason">;

// The last messages stay on screen before the result takes their place: for a moment at level one, and until the player moves on at level
// three, whose last lines are the answer to the whole negotiation.
export function useReadingPause(attempt: PausableAttempt): readonly [boolean, () => void] {
  const [tracked, setTracked] = useState(attempt);
  const [pausedId, setPausedId] = useState<string | null>(null);
  if (tracked.id !== attempt.id || tracked.status !== attempt.status) {
    setTracked(attempt);
    setPausedId(endedWithMessage(tracked, attempt) ? attempt.id : null);
  }
  useEffect(() => {
    if (pausedId === null || attempt.levelId === 3) return;
    const timer = setTimeout(() => setPausedId(null), LEVEL_ONE_READING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [pausedId, attempt.levelId]);
  return [pausedId === attempt.id, () => setPausedId(null)];
}

function endedWithMessage(before: PausableAttempt, after: PausableAttempt) {
  if ((after.levelId !== 1 && after.levelId !== 3) || before.id !== after.id || before.status !== "active") return false;
  return (after.status === "completed" || after.status === "game_over") && after.terminationReason !== "time_expired";
}
