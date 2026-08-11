import { z } from "zod";

export const tamPayloadSchema = z.object({
  perceivedUsefulness: z.coerce.number().int().min(1).max(5),
  perceivedEaseOfUse: z.coerce.number().int().min(1).max(5),
  behavioralIntention: z.coerce.number().int().min(1).max(5),
  comments: z.string().trim().max(2_000).optional(),
});
