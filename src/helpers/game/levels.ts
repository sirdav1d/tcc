import type { GameLevelId, GamePhase, LevelDefinition } from "@/types/domain";
import { LEVELS } from "@/constants/levels";

export function getPhaseLabel(phase: GamePhase) {
  return {
    briefing: "Briefing",
    warmup: "Aquecimento",
    simulation: "Simulação",
    boss: "Boss fight",
  }[phase];
}

export function getLevel(levelId: GameLevelId): LevelDefinition {
  return LEVELS[levelId];
}

export function nextLevel(levelId: GameLevelId): GameLevelId {
  if (levelId >= 5) {
    return 5;
  }

  return (levelId + 1) as GameLevelId;
}
