"use server";

import { redirect } from "next/navigation";
import { AUTH_ROUTES } from "@/constants/auth";
import { requestPasswordResetSchema, updatePasswordSchema } from "@/lib/validation/auth";
import type { AuthActionState } from "@/types/auth";

export async function requestPasswordResetAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const payload = requestPasswordResetSchema.safeParse({ email: formData.get("email") });
  if (!payload.success) {
    return { fieldErrors: payload.error.flatten().fieldErrors };
  }

  return { status: "recovery-requested", preview: true };
}

export async function previewPasswordResetAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const payload = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!payload.success) {
    return { fieldErrors: payload.error.flatten().fieldErrors };
  }

  redirect(`${AUTH_ROUTES.passwordUpdated}?preview=1`);
}
