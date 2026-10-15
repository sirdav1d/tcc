import { z } from "zod";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";

const plainText = z.string().trim().regex(/^[^—–]*$/);
const shortText = plainText.min(3).max(120);
const explanation = plainText.min(10).max(400);

export const levelZeroCommercialContextSchema = tenantConfigPayloadSchema.pick({
  market: true,
  idealCustomerProfile: true,
  productPainPoints: true,
  commonObjections: true,
  decisionCriteria: true,
}).refine((context) => !context.idealCustomerProfile.toLowerCase().includes("complete o onboarding"));

export const levelZeroExampleSchema = z.strictObject({
  company: shortText,
  contactName: shortText,
  contactRole: shortText,
  approverRole: shortText,
  pain: explanation,
  impact: explanation,
  purchaseTrigger: explanation,
  nextMeeting: shortText,
});
