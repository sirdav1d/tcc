import { z } from "zod";
import { AI_TOKEN_LIMIT_MAX } from "@/constants/ai-usage";
import { PROFILE_AVATARS } from "@/constants/profile-avatars";

export const profileAvatarSchema = z.object({
  avatarId: z.enum(PROFILE_AVATARS.map(({ id }) => id)),
}).strict();

export const profileNameSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
}).strict();

export const profilePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  password: z.string().min(8).max(128),
  confirmation: z.string().min(8).max(128),
}).strict().refine(({ password, confirmation }) => password === confirmation, {
  message: "A confirmação deve ser igual à nova senha.",
  path: ["confirmation"],
});

export const profileTokenLimitSchema = z.object({
  monthlyTokenLimit: z.number().int().min(0).max(AI_TOKEN_LIMIT_MAX).nullable(),
}).strict();
