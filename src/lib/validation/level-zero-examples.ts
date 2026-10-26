import { z } from "zod";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";
import { LEVEL_ZERO_CASE_MAX_CHARACTERS } from "@/constants/level-zero-ai";

const plainText = z.string().trim().regex(/^[^—–\r\n]*$/);

export const levelZeroCommercialContextSchema = tenantConfigPayloadSchema.pick({
  market: true,
  idealCustomerProfile: true,
  productPainPoints: true,
  commonObjections: true,
  decisionCriteria: true,
}).refine((context) => !context.idealCustomerProfile.toLowerCase().includes("complete o onboarding"));

export const levelZeroExampleSchema = z.strictObject({
  company: plainText.min(3).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.company),
  contactName: plainText.min(3).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.contactName),
  contactRole: plainText.min(3).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.contactRole),
  approverRole: plainText.min(3).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.approverRole),
  pain: plainText.min(10).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.pain),
  impact: plainText.min(10).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.impact),
  purchaseTrigger: plainText.min(10).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.purchaseTrigger),
  nextMeeting: plainText.min(3).max(LEVEL_ZERO_CASE_MAX_CHARACTERS.nextMeeting),
});
