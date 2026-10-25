import { RECOVERY_WINS_REQUIRED } from "@/constants/game";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import type { UserJourney } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";

export function getSimulationOutcome(attempt: AttemptView, journey: UserJourney) {
  if (attempt.status === "active") return null;

  const kind = terminalKind(attempt, journey);
  const recovering = ["boss_loss", "loss", "recovery"].includes(kind);
  return {
    kind,
    bossUnlocked: kind === "won" && canEnterChallenge(attempt, journey),
    nextLevel: kind === "level_complete" && journey.currentLevel > attempt.levelId
      ? journey.currentLevel
      : null,
    recovery: recovering ? recoveryProgress(journey.recoveryWinsNeeded) : null,
  };
}

// Observed criteria are stored with the level prefix (`n1.fit-decision`); rubric ids are not.
export function listMissingCriteria(attempt: Pick<AttemptView, "levelId" | "observedCriteria">) {
  const observed = new Set(attempt.observedCriteria);
  return PEDAGOGY_RUBRICS[attempt.levelId].criteria.filter((id) => !observed.has(`n${attempt.levelId}.${id}`));
}

function terminalKind(attempt: AttemptView, journey: UserJourney) {
  if (attempt.status === "abandoned") return "abandoned" as const;
  if (attempt.status === "game_over") return attempt.phase === "boss" ? "boss_loss" as const : "loss" as const;
  if (attempt.phase === "simulation") return journey.recoveryWinsNeeded > 0 ? "recovery" as const : "won" as const;
  if (!journey.completedLevels.includes(attempt.levelId)) return "attempt_complete" as const;
  return attempt.levelId === 5 ? "track_complete" as const : "level_complete" as const;
}

function recoveryProgress(winsNeeded: number) {
  if (winsNeeded <= 0) return null;
  const remaining = Math.min(RECOVERY_WINS_REQUIRED, winsNeeded);
  return { wins: RECOVERY_WINS_REQUIRED - remaining, required: RECOVERY_WINS_REQUIRED, remaining };
}

function canEnterChallenge(attempt: AttemptView, journey: UserJourney) {
  return journey.currentLevel === attempt.levelId &&
    journey.phase === "simulation" &&
    journey.recoveryWinsNeeded === 0 &&
    journey.bossFightsUnlocked[attempt.levelId];
}
