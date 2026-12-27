import { z } from "zod";
import { levelZeroCommercialContextSchema } from "@/lib/validation/level-zero-examples";
import { answerOptionsHold, levelTwoConversationHolds, reasonOptionsHold, soundsSpoken } from "@/helpers/game/level-two-material";
import { LEVEL_THREE_MATERIAL_MAX_CHARACTERS, LEVEL_THREE_OPTION_IDS } from "@/constants/level-three-material";
import { LEVEL_TWO_MATERIAL_MAX_CHARACTERS, LEVEL_TWO_OPTION_IDS } from "@/constants/level-two-material";
import { offerConditionsSchema } from "@/lib/validation/tenant-config";

// The pattern is checked only here: a provider refuses the whole request when one field limits its length and its pattern.
const text = (max: number) => z.string().trim().min(3).max(max).refine((value) => /^[^—–\r\n]*$/.test(value));

// The same commercial context as the level zero examples: market, ICP, pain points, objections and criteria.
export const levelTwoMaterialContextSchema = levelZeroCommercialContextSchema;

// Level three is the only one that plays with the registered offer conditions.
export const levelThreeMaterialContextSchema = levelTwoMaterialContextSchema.and(z.object({ offerConditions: offerConditionsSchema }));

const optionsSchema = (ids: readonly string[], max: number) => z.strictObject(Object.fromEntries(
  ids.map((id) => [id, text(max)]),
));

// The scene is the server's: written by the AI, it told the answer or things that the lead had not said.
const speechSchema = (ids: readonly string[], max: { leadQuote: number; option: number }) => z.strictObject({
  leadQuote: text(max.leadQuote),
  options: optionsSchema(ids, max.option),
});

// Stored material goes through here too, so one that breaks these rules is written again on the next visit.
export const levelTwoMaterialSchema = z.strictObject({
  story: text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.story),
  situations: z.strictObject({
    request: speechSchema(LEVEL_TWO_OPTION_IDS.request, LEVEL_TWO_MATERIAL_MAX_CHARACTERS),
    question: speechSchema(LEVEL_TWO_OPTION_IDS.question, LEVEL_TWO_MATERIAL_MAX_CHARACTERS),
    diagnosis: speechSchema(LEVEL_TWO_OPTION_IDS.diagnosis, LEVEL_TWO_MATERIAL_MAX_CHARACTERS),
  }).refine(levelTwoConversationHolds),
});

export const levelTwoMaterialCheckSchema = z.strictObject({ answers: z.boolean(), sensible: z.boolean(), solves: z.boolean(), invents: z.boolean() });

const answerSchema = z.strictObject({
  leadQuote: text(LEVEL_THREE_MATERIAL_MAX_CHARACTERS.leadQuote),
  // One list of texts, not a tuple: structured-output providers reject the tuple's per-position items.
  conditions: z.array(text(LEVEL_THREE_MATERIAL_MAX_CHARACTERS.condition)).length(2, { abort: true }),
  options: optionsSchema(LEVEL_THREE_OPTION_IDS.answer, LEVEL_THREE_MATERIAL_MAX_CHARACTERS.option),
}).refine(answerOptionsHold);

export const levelThreeMaterialSchema = z.strictObject({
  objection: text(LEVEL_THREE_MATERIAL_MAX_CHARACTERS.objection),
  story: text(LEVEL_THREE_MATERIAL_MAX_CHARACTERS.story),
  situations: z.strictObject({
    welcome: speechSchema(LEVEL_THREE_OPTION_IDS.welcome, LEVEL_THREE_MATERIAL_MAX_CHARACTERS),
    reason: speechSchema(LEVEL_THREE_OPTION_IDS.reason, LEVEL_THREE_MATERIAL_MAX_CHARACTERS).refine(({ options }) => reasonOptionsHold(options)),
    answer: answerSchema,
  }).refine((situations) => Object.values(situations).every(({ leadQuote, options }) => soundsSpoken([leadQuote, ...Object.values(options)]))),
});
