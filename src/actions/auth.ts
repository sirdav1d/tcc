"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";
import { sanitizeNextPath } from "@/helpers/auth/paths";

export type AuthActionState = {
  error?: string;
};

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
    return { error: "Dados de acesso inválidos." };
  }

  const { email, password } = payload.data;
  const nextPath = sanitizeNextPath(payload.data.next);
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function signUpAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const unavailableSupabase = unavailableSupabaseError();
  if (unavailableSupabase) return unavailableSupabase;

  const payload = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    fullName: formData.get("fullName"),
    next: formData.get("next"),
  });

  if (!payload.success) {
    return { error: "Dados de cadastro inválidos." };
  }

  const { email, password, fullName } = payload.data;
  const supabase = await createServerSupabaseClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback`,
      data: {
        full_name: fullName,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard?signup=created");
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
