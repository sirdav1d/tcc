import { LEVEL_TWO_GENERIC_EXAMPLE, LEVEL_TWO_SITUATION_IDS } from "@/constants/level-two-material";
import { WARMUPS } from "@/constants/warmups";
import { COMMON_STEMS, sharedStems, stemsOf } from "@/helpers/game/lead-case";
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

const OPEN_QUESTION = /^(como|o que|qual|quais|quando|onde|em que)\b/i;

export function questionOptionsHold({ usage, confirm, shift }: Record<string, string>): boolean {
  return [usage, confirm, shift].every((option) => option.endsWith("?")) && OPEN_QUESTION.test(usage);
}

// Share of the words of the bare conclusion that the right diagnosis repeats: both must say the same need.
const SAME_NEED_SHARE = 0.6;
const DENIES_THE_FACT = /\b(?:nunca|não|sem)\b.*\b(?:mencion|diss|dit|cont|fala|falou|inform|relat|evid)/i;

// The warmup must not praise a diagnosis the game would refuse: the right one brings the conclusion and two things the lead said.
// The invented one states its fact as true; admitting that the lead never said it would give the answer away.
export function diagnosisOptionsHold({ leadQuote, options }: { leadQuote: string; options: Record<string, string> }): boolean {
  const grounded = new Set(stemsOf(options.grounded));
  const conclusion = new Set(stemsOf(options.conclusion).filter((stem) => !COMMON_STEMS.has(stem)));
  return Object.values(options).every((option) => /\bprecisa\b/i.test(option))
    && !DENIES_THE_FACT.test(options.invented)
    && sharedStems(options.conclusion, grounded, COMMON_STEMS) >= conclusion.size * SAME_NEED_SHARE
    && sharedStems(leadQuote, grounded, new Set([...COMMON_STEMS, ...conclusion])) >= 2;
}

// Stored material is reused only while the company context keeps the version it was generated from.
export function isCurrentLevelTwoMaterial(storedVersion: string, contextVersion: string) {
  return new Date(storedVersion).getTime() === new Date(contextVersion).getTime();
}
