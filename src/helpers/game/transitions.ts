import type { GamePhase, UserJourney } from "@/types/domain";

export function getAllowedTransitions(journey: UserJourney): GamePhase[] {
  if (journey.currentLevel === 0) return [];
  if (journey.phase === "briefing") return ["warmup"];
  if (journey.phase === "warmup") {
    return journey.warmupCompletedLevels?.includes(journey.currentLevel) ? ["simulation"] : [];
  }
  if (journey.phase === "simulation" && journey.bossFightsUnlocked[journey.currentLevel] && journey.recoveryWinsNeeded === 0) return ["boss"];
  return [];
}
