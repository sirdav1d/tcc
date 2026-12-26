import { LEVEL_TWO_GENERIC_EXAMPLE, LEVEL_TWO_SITUATION_IDS } from "@/constants/level-two-material";
import { WARMUPS } from "@/constants/warmups";
import type { LevelTwoMaterialContent, LevelTwoMaterialView, LevelTwoSituationSlot } from "@/types/level-two-material";
import type { WarmupQuestion } from "@/types/warmup";

const SLOTS = Object.keys(LEVEL_TWO_SITUATION_IDS) as LevelTwoSituationSlot[];

// Without company material, the generic warmup and example keep the same ids and roles.
export function buildLevelTwoMaterialView(content: LevelTwoMaterialContent | null): LevelTwoMaterialView {
  if (!content) return { source: "generic", example: LEVEL_TWO_GENERIC_EXAMPLE, questions: WARMUPS[2] };
  return {
    source: "company",
    example: content.example,
    questions: SLOTS.map((slot) => companyQuestion(slot, content)),
  };
}

function companyQuestion(slot: LevelTwoSituationSlot, content: LevelTwoMaterialContent): WarmupQuestion {
  const template = WARMUPS[2].find(({ id }) => id === LEVEL_TWO_SITUATION_IDS[slot])!;
  const texts = content.situations[slot];
  return {
    ...template,
    leadQuote: texts.leadQuote,
    situation: texts.situation,
    options: template.options.map(({ id }) => ({ id, label: texts.options[id] })),
  };
}

// Stored material is reused only while the company context keeps the version it was generated from.
export function isCurrentLevelTwoMaterial(storedVersion: string, contextVersion: string) {
  return new Date(storedVersion).getTime() === new Date(contextVersion).getTime();
}
