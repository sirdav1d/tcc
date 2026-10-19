"use client";

import { useState, useTransition } from "react";
import { setPhaseAction } from "@/actions/game";
import { getAllowedTransitions } from "@/helpers/game/transitions";
import type { GameLevelId, GamePhase, UserJourney } from "@/types/domain";

export function useJourneyTransition(journey: UserJourney, onChanged: (journey: UserJourney) => void, beforeChange?: () => Promise<void>, adminOverride = false) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const allowed = getAllowedTransitions(journey);
  function change(phase: GamePhase, levelId: GameLevelId = journey.currentLevel) {
    if (pending || levelId === 0) return;
    if (!adminOverride && (levelId !== journey.currentLevel || !allowed.includes(phase))) return;
    startTransition(async () => {
      try {
        await beforeChange?.();
        const result = await setPhaseAction({ action: "set-phase", levelId, phase, expectedJourneyVersion: journey.version, ...(adminOverride ? { adminOverride: true } : {}) });
        if ("journey" in result) onChanged(result.journey);
        setError(result.ok ? null : result.error);
      } catch { setError("Não foi possível confirmar a mudança de fase."); }
    });
  }
  return { allowed, pending, error, change };
}
