import type { GameLevelId, GamePhase, UserJourney } from "./domain";
export type PhaseChangeRequest = { levelId: GameLevelId; phase: GamePhase; expectedJourneyVersion: number; adminOverride: boolean };
export type JourneyMutationResult = { ok: true; journey: UserJourney; alreadyCompleted: boolean }
  | { ok: false; code: "state-conflict"; journey: UserJourney };
