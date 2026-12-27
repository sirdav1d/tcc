import type { LevelTwoSituationSlot } from "@/types/level-two-material";

export const LEVEL_TWO_MATERIAL_AI_ACTIVITY = "level-two-material";
export const LEVEL_TWO_MATERIAL_MAX_OUTPUT_TOKENS = 2400;
export const LEVEL_TWO_MATERIAL_PROVIDER_TIMEOUT_MS = 30000;

// Each option id is a fixed role. The server grades by role, so the company's wording can change freely.
export const LEVEL_TWO_OPTION_IDS: Record<LevelTwoSituationSlot, readonly string[]> = {
  request: ["accept", "investigate", "offer"],
  question: ["usage", "confirm", "shift"],
  diagnosis: ["grounded", "conclusion", "invented"],
};

// Ids of the warmup questions that carry each slot. They match WARMUPS[2] and WARMUP_ANSWERS[2].
export const LEVEL_TWO_SITUATION_IDS: Record<LevelTwoSituationSlot, string> = {
  request: "n2-request",
  question: "n2-question",
  diagnosis: "n2-diagnosis",
};

export const LEVEL_TWO_MATERIAL_MAX_CHARACTERS = {
  leadQuote: 160,
  situation: 200,
  option: 160,
} as const;
