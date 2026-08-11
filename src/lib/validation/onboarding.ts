import { z } from "zod";

export const onboardingExtractionPayloadSchema = z.object({
  description: z.string().trim().min(20).max(8_000),
  persist: z.boolean().default(true),
});
