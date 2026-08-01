import { z } from "zod";

export const tenantConfigPayloadSchema = z.object({
  salesFramework: z.string().trim().min(3),
  idealCustomerProfile: z.string().trim().min(10),
  productPainPoints: z.array(z.string().trim().min(2)).min(1),
  commonObjections: z.array(z.string().trim().min(2)).min(1),
  averageTicket: z.coerce.number().nonnegative(),
  market: z.string().trim().min(2),
  decisionCriteria: z.array(z.string().trim().min(2)).min(1),
});

export type TenantConfigPayload = z.infer<typeof tenantConfigPayloadSchema>;
