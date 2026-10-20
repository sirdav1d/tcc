import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/constants/auth";

const emailSchema = z.email().max(254);
const newPasswordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  next: z.unknown().optional(),
});

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(2).max(120),
  password: newPasswordSchema,
});

export const requestPasswordResetSchema = z.object({ email: emailSchema });

export const updatePasswordSchema = z.object({
  password: newPasswordSchema,
  confirmPassword: newPasswordSchema,
}).refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "As senhas devem ser iguais.",
});
