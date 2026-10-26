import { z } from "zod";
import { SELLER_EMAIL_MAX_LENGTH, SELLER_NAME_MAX_LENGTH } from "@/constants/sellers";

export const sellerInputSchema = z.object({
  fullName: z.string().trim().min(2, "Informe o nome completo.").max(SELLER_NAME_MAX_LENGTH),
  email: z.string().trim().toLowerCase().max(SELLER_EMAIL_MAX_LENGTH).pipe(z.email("Informe um e-mail válido.")),
}).strict();
export const sellerUpdateSchema = sellerInputSchema.pick({ fullName: true }).extend({ id: z.uuid() }).strict();
export const sellerDeleteSchema = z.object({ id: z.uuid() }).strict();
