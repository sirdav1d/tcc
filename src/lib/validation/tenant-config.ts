import { z } from "zod";
import { CONDITION_MAX_CHARACTERS, CONDITION_MIN_CHARACTERS } from "@/constants/pedagogy";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { MAX_OFFER_CONDITIONS } from "@/constants/tenant-config";

export const icpCriteriaSchema = z.strictObject({
  segments: z.array(z.enum(["B2B", "B2C"])).min(1).max(2)
    .refine((segments) => new Set(segments).size === segments.length, "Segmentos duplicados."),
  size: z.strictObject({
    label: z.string().trim().min(2).max(60),
    minimum: z.number().int().positive(),
  }).nullable(),
  redFlags: z.array(z.string().trim().min(2).max(160)).max(3),
});

export const offerConditionsSchema = z.array(z.string().trim().min(CONDITION_MIN_CHARACTERS).max(CONDITION_MAX_CHARACTERS)).max(MAX_OFFER_CONDITIONS);

export const tenantConfigPayloadSchema = z.object({
  salesFramework: z.literal(SALES_FRAMEWORK).default(SALES_FRAMEWORK),
  idealCustomerProfile: z.string().trim().min(10),
  productPainPoints: z.array(z.string().trim().min(2)).min(1),
  commonObjections: z.array(z.string().trim().min(2)).min(1),
  averageTicket: z.coerce.number().nonnegative(),
  market: z.string().trim().min(2),
  decisionCriteria: z.array(z.string().trim().min(2)).min(1),
  icpCriteria: icpCriteriaSchema.nullable(),
  offerConditions: offerConditionsSchema.default([]),
});
