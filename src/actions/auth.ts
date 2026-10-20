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
    if (error) return { error: error.message };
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
