import { z } from "zod";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";

export const tenantConfigPayloadSchema = z.object({
  salesFramework: z.literal(SALES_FRAMEWORK).default(SALES_FRAMEWORK),
  idealCustomerProfile: z.string().trim().min(10),
  productPainPoints: z.array(z.string().trim().min(2)).min(1),
  commonObjections: z.array(z.string().trim().min(2)).min(1),
  averageTicket: z.coerce.number().nonnegative(),
  market: z.string().trim().min(2),
  decisionCriteria: z.array(z.string().trim().min(2)).min(1),
});

export type TenantConfigPayload = z.infer<typeof tenantConfigPayloadSchema>;
