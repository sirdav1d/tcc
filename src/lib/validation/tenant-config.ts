import { z } from "zod";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";

export const icpCriteriaSchema = z.strictObject({
  segments: z.array(z.enum(["B2B", "B2C"])).min(1).max(2)
    .refine((segments) => new Set(segments).size === segments.length, "Segmentos duplicados."),
  size: z.strictObject({
    label: z.string().trim().min(2).max(60),
    minimum: z.number().int().positive(),
  }).nullable(),
  redFlags: z.array(z.string().trim().min(2).max(160)).max(3),
});

export const tenantConfigPayloadSchema = z.object({
  salesFramework: z.literal(SALES_FRAMEWORK).default(SALES_FRAMEWORK),
  idealCustomerProfile: z.string().trim().min(10),
  productPainPoints: z.array(z.string().trim().min(2)).min(1),
  commonObjections: z.array(z.string().trim().min(2)).min(1),
  averageTicket: z.coerce.number().nonnegative(),
  market: z.string().trim().min(2),
  decisionCriteria: z.array(z.string().trim().min(2)).min(1),
  icpCriteria: icpCriteriaSchema.nullable(),
});
