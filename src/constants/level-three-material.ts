import { CONDITION_MAX_CHARACTERS } from "@/constants/pedagogy";
import type { LevelThreeSituationSlot } from "@/types/level-two-material";

export const LEVEL_THREE_MATERIAL_AI_ACTIVITY = "level-three-material";
export const LEVEL_THREE_MATERIAL_MAX_OUTPUT_TOKENS = 2400;
export const LEVEL_THREE_MATERIAL_PROVIDER_TIMEOUT_MS = 30000;

// Each option id is a fixed role. The server grades by role, so the company's wording can change freely.
export const LEVEL_THREE_OPTION_IDS: Record<LevelThreeSituationSlot, readonly string[]> = {
  welcome: ["argue", "acknowledge", "pressure"],
  reason: ["features", "discount", "open"],
  answer: ["solves", "unrelated", "unlisted"],
};

// Ids of the warmup questions that carry each slot. They match WARMUPS[3] and WARMUP_ANSWERS[3].
export const LEVEL_THREE_SITUATION_IDS: Record<LevelThreeSituationSlot, string> = {
  welcome: "n3-welcome",
  reason: "n3-reason",
  answer: "n3-answer",
};

export const LEVEL_THREE_MATERIAL_MAX_CHARACTERS = {
  objection: 120,
  story: 300,
  leadQuote: 160,
  condition: CONDITION_MAX_CHARACTERS,
  option: 160,
} as const;
