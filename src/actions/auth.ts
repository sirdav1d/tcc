"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";
import { resolveAuthDestination } from "@/helpers/auth/paths";
import { getCurrentActor } from "@/lib/auth/current-user";
import type { AuthActionState } from "@/types/auth";

// Supabase messages are in English and may change; the UI only shows known codes in Portuguese.
const SIGN_IN_ERROR_MESSAGES = new Map([
  ["invalid_credentials", "E-mail ou senha incorretos."],
  ["email_not_confirmed", "Confirme seu e-mail antes de entrar."],
  ["over_request_rate_limit", "Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente."],
  ["user_banned", "Seu acesso está bloqueado. Fale com o gestor da sua empresa."],
]);

function signInErrorMessage(error: { code?: string | null }) {
  return SIGN_IN_ERROR_MESSAGES.get(error.code ?? "") ?? "Não foi possível entrar. Tente novamente.";
}

export async function signInAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const unavailableSupabase = unavailableSupabaseError();
  if (unavailableSupabase) return unavailableSupabase;

  const payload = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
  });

  if (!payload.success) {
    return { error: "Dados de acesso inválidos.", fieldErrors: payload.error.flatten().fieldErrors };
  }

  const { email, password, next } = payload.data;
  let destination: string;
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: signInErrorMessage(error) };
    if (!data.session || !data.user) return { error: "Não foi possível iniciar a sessão." };

    const actor = await getCurrentActor();
    if (actor.demoMode || actor.supabaseUserId !== data.user.id) {
      return { error: "Não foi possível carregar o perfil da sessão." };
    }
    destination = resolveAuthDestination(next, actor.user.role);
  } catch (error) {
    unstable_rethrow(error);
    return { error: "Não foi possível carregar a sessão e o perfil. Tente novamente." };
  }

  revalidatePath("/", "layout");
  redirect(destination);
}

export async function signUpAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const payload = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    fullName: formData.get("fullName"),
    next: formData.get("next"),
  });

  if (!payload.success) {
    return { error: "Dados de cadastro inválidos.", fieldErrors: payload.error.flatten().fieldErrors };
  }

  return { status: "confirmation-required", preview: true };
}

export async function signOutAction() {
  if (hasSupabasePublicEnv()) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  }

  revalidatePath("/", "layout");
  redirect("/");
}

function unavailableSupabaseError(): AuthActionState | undefined {
  if (hasSupabasePublicEnv()) return undefined;

  if (isLocalSupabaseDemoAllowed()) {
    redirect("/dashboard?auth=demo");
  }

  return {
    error: "Variáveis públicas do Supabase são obrigatórias fora do modo demo local.",
  };
}
