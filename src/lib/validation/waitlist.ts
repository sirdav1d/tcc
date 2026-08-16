import { z } from "zod";

export const waitlistPayloadSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .transform((value) => value.toLowerCase())
    .pipe(z.email().max(254)),
  companyWebsite: z.literal("").optional().default(""),
});

export type WaitlistPayload = z.infer<typeof waitlistPayloadSchema>;
