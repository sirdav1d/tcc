"use server";

import { redirect } from "next/navigation";
import { AUTH_RECOVERY_FLOW, AUTH_ROUTES } from "@/constants/auth";
import { getApplicationOrigin } from "@/lib/app-origin";
import { getPasswordRecoveryUserId } from "@/lib/auth/password-recovery";
import { createServerSupabaseClient, hasSupabasePublicEnv } from "@/lib/supabase/clients";
import { requestPasswordResetSchema, updatePasswordSchema } from "@/lib/validation/auth";
import type { AuthActionState } from "@/types/auth";

const RECOVERY_RATE_LIMIT_CODES = new Set(["over_email_send_rate_limit", "over_request_rate_limit"]);
const PASSWORD_UPDATE_ERROR_MESSAGES = new Map([
  ["same_password", "Escolha uma senha diferente da atual."],
  ["weak_password", "Escolha uma senha mais forte."],
]);

export async function requestPasswordResetAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const payload = requestPasswordResetSchema.safeParse({ email: formData.get("email") });
  if (!payload.success) {
    return { fieldErrors: payload.error.flatten().fieldErrors };
  }
  // The local demo without Supabase keeps the flow as a preview.
  if (!hasSupabasePublicEnv()) return { status: "recovery-requested", preview: true };

  const origin = getApplicationOrigin();
  if (!origin) return { error: "O endereço da aplicação precisa ser configurado para enviar o link." };
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(payload.data.email, {
    redirectTo: `${origin}${AUTH_ROUTES.callback}?flow=${AUTH_RECOVERY_FLOW}`,
  });
  // Supabase does not reveal whether the e-mail has an account, and neither does the confirmation.
  if (!error) return { status: "recovery-requested" };
  if (RECOVERY_RATE_LIMIT_CODES.has(error.code ?? "")) {
    return { error: "Muitos pedidos de link. Aguarde alguns minutos e tente novamente." };
  }
  console.error("Password recovery e-mail failed.", { code: error.code });
  return { error: "Não foi possível enviar o link agora. Tente novamente em alguns minutos." };
}

export async function updateRecoveredPasswordAction(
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
  // Only a recent recovery link replaces the current-password check required in /perfil.
  if (!(await getPasswordRecoveryUserId())) {
    return { error: "Este link expirou. Solicite um novo link de recuperação." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password: payload.data.password });
  if (error) {
    return { error: PASSWORD_UPDATE_ERROR_MESSAGES.get(error.code ?? "") ?? "Não foi possível salvar a nova senha. Tente novamente." };
  }
  // A recovered account may have been exposed: end every session and ask for a new sign-in.
  await supabase.auth.signOut();
  redirect(`${AUTH_ROUTES.passwordUpdated}?updated=1`);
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
