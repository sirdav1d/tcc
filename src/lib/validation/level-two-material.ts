import { z } from "zod";
import { levelZeroCommercialContextSchema } from "@/lib/validation/level-zero-examples";
import { diagnosisOptionsHold, questionOptionsHold } from "@/helpers/game/level-two-material";
import { LEVEL_TWO_MATERIAL_MAX_CHARACTERS, LEVEL_TWO_OPTION_IDS } from "@/constants/level-two-material";

const plainText = z.string().trim().regex(/^[^—–\r\n]*$/);
const text = (max: number) => plainText.min(3).max(max);

// The same commercial context as the level zero examples: market, ICP, pain points, objections and criteria.
export const levelTwoMaterialContextSchema = levelZeroCommercialContextSchema;

const situationSchema = (slot: keyof typeof LEVEL_TWO_OPTION_IDS) => z.strictObject({
  leadQuote: text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.leadQuote),
  situation: text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.situation),
  options: z.strictObject(Object.fromEntries(
    LEVEL_TWO_OPTION_IDS[slot].map((id) => [id, text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.option)]),
  )),
});

export const levelTwoMaterialSchema = z.strictObject({
  example: z.strictObject({
    opening: text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.opening),
    investigatingQuestion: text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.investigatingQuestion),
    rushedOffer: text(LEVEL_TWO_MATERIAL_MAX_CHARACTERS.rushedOffer),
  }),
  situations: z.strictObject({
    request: situationSchema("request"),
    // Stored material goes through here too, so one that breaks these rules is written again on the next visit.
    question: situationSchema("question").refine(({ options }) => questionOptionsHold(options)),
    diagnosis: situationSchema("diagnosis").refine(diagnosisOptionsHold),
  }),
});
