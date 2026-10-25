"use server";

import { SIMULATOR_PATH } from "@/constants/simulation";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { actionErrorResult, requireActionActor } from "@/lib/auth/action-guard";
import { createServerSupabaseClient } from "@/lib/supabase/clients";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { updatePasswordSchema } from "@/lib/validation/auth";
import type { AuthActionState } from "@/types/auth";

export async function setInvitationPasswordAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = updatePasswordSchema.safeParse({ password: formData.get("password"), confirmPassword: formData.get("confirmPassword") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  try {
    const actor = await requireActionActor("sdr");
    const client = await createServerSupabaseClient();
    const { data, error } = await client.auth.getUser();
    if (error || actor.demoMode || actor.user.role !== "sdr" || data.user?.id !== actor.supabaseUserId || !data.user.invited_at || data.user.app_metadata.cernify_invitation_pending !== true) return { error: "Este convite não está disponível. Solicite um novo acesso ao gestor." };
    const changed = await client.auth.updateUser({ password: parsed.data.password });
    if (changed.error) return { error: "Não foi possível definir a senha. Tente novamente." };
    const finished = await createAdminSupabaseClient().auth.admin.updateUserById(data.user.id, { app_metadata: { cernify_invitation_pending: false } });
    if (finished.error) return { error: "Não foi possível concluir o convite. Tente novamente." };
  } catch (error) { return actionErrorResult(error, "Não foi possível confirmar o convite."); }
  revalidatePath("/", "layout");
  redirect(SIMULATOR_PATH);
}
