import { RECOVERY_WINS_REQUIRED, SIMULATION_WINS_TO_UNLOCK } from "@/constants/game";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import type { GameLevelId, SimulationEvaluation, UserJourney } from "@/types/domain";
import type { AttemptView, TurnResult } from "@/types/simulation";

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
    practice: kind === "won" && journey.currentLevel === attempt.levelId ? getUnlockProgress(journey, attempt.levelId) : null,
  };
}

// Progress toward the challenge of a level that needs more than one simulation win.
export function getUnlockProgress(journey: UserJourney, levelId: GameLevelId) {
  const required = SIMULATION_WINS_TO_UNLOCK[levelId];
  if (required <= 1 || journey.bossFightsUnlocked[levelId] || journey.recoveryWinsNeeded > 0) return null;
  const wins = Math.min(journey.consecutiveSimulationWins, required - 1);
  return { wins, required, remaining: required - wins };
}

// Levels where the seller decides whether the lead fits.
const PROFILE_LEVELS: ReadonlySet<GameLevelId> = new Set<GameLevelId>([1, 4]);

// Level 5 gives no help in any phase.
const isUnaided = ({ levelId, phase }: AttemptView) => levelId === 5 || (phase === "boss" && PROFILE_LEVELS.has(levelId));

// While an attempt with no help is active, the browser must not learn the lead type from the evaluation.
// While a Level 2 attempt is active, the judge's comment stays out of the browser unless it was already said in the conversation.
export function playerVisibleTurn(result: TurnResult): TurnResult {
  const { attempt, evaluation } = result;
  if (attempt.levelId === 2 && attempt.status === "active" && !attempt.messages.some((message) => message.role === "assistant" && message.content === evaluation.leadReplyText)) {
    return { ...result, evaluation: { ...evaluation, leadReplyText: "" } };
  }
  if (attempt.status !== "active" || !isUnaided(attempt)) return result;
  const visible: SimulationEvaluation = { ...evaluation, feedback: "", evidenceIds: [],
    failureCodes: evaluation.failureCodes?.filter((code) => code === "violated:confrontation") };
  delete visible.intents;
  delete visible.disclosedFactIds;
  delete visible.disclosures;
  delete visible.levelTwo;
  return { ...result, evaluation: visible };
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

export function recoveryProgress(winsNeeded: number) {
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
