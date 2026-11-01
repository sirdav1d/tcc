"use server";

import { revalidatePath } from "next/cache";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
  type ActionFailure,
} from "@/lib/auth/action-guard";
import { updatePersonalAiTokenLimit } from "@/lib/supabase/ai-usage-report";
import { PERSONAL_AI_PROVIDER_ENABLED } from "@/constants/ai-usage";
import { createServerSupabaseClient } from "@/lib/supabase/clients";
import {
  profileNameSchema,
  profileAvatarSchema,
  profilePasswordSchema,
  profileTokenLimitSchema,
} from "@/lib/validation/profile";

type ProfileActionResult = { ok: true } | ActionFailure;

export async function updateProfileAvatarAction(input: unknown): Promise<ProfileActionResult> {
  const parsed = profileAvatarSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);
  try {
    const actor = await requireActionActor("sdr");
    if (!actor.demoMode) {
      const client = await createServerSupabaseClient();
      const { data, error } = await client.auth.updateUser({ data: { avatar_id: parsed.data.avatarId } });
      if (error || !data.user) return { ok: false, error: "Não foi possível salvar seu avatar." };
      // Pages read the avatar from the JWT claims, so reissue the session to carry the new metadata.
      await client.auth.refreshSession();
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return actionErrorResult(error, "Não foi possível salvar seu avatar.");
  }
}

export async function updateProfileNameAction(input: unknown): Promise<ProfileActionResult> {
  const parsed = profileNameSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("sdr");
    if (!actor.demoMode) await updateActorName(actor.user.id, actor.tenant.id, parsed.data.fullName);
    revalidatePath("/perfil");
    return { ok: true };
  } catch (error) {
    return actionErrorResult(error, "Não foi possível salvar seu nome.");
  }
}

export async function updateProfilePasswordAction(input: unknown): Promise<ProfileActionResult> {
  const parsed = profilePasswordSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("sdr");
    if (!actor.demoMode) {
      const supabase = await createServerSupabaseClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
        current_password: parsed.data.currentPassword,
      });
      if (error) return passwordErrorResult(error);
    }
    revalidatePath("/perfil");
    return { ok: true };
  } catch (error) {
    return actionErrorResult(error, "Não foi possível alterar sua senha.");
  }
}

export async function updateProfileTokenLimitAction(input: unknown): Promise<ProfileActionResult> {
  const parsed = profileTokenLimitSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);
  if (!PERSONAL_AI_PROVIDER_ENABLED) return { ok: false, error: "O limite pessoal de IA está disponível apenas com um provedor próprio configurado." };

  try {
    const actor = await requireActionActor("sdr");
    if (!actor.demoMode) await updatePersonalAiTokenLimit(actor, parsed.data.monthlyTokenLimit);
    revalidatePath("/perfil");
    return { ok: true };
  } catch (error) {
    return actionErrorResult(error, "Não foi possível salvar seu limite de IA.");
  }
}

async function updateActorName(userId: string, tenantId: string, fullName: string) {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("users")
    .update({ full_name: fullName })
    .eq("id", userId)
    .eq("tenant_id", tenantId)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error || data?.id !== userId) throw new Error("Perfil não atualizado.");
}

function passwordErrorResult(error: { code?: string | null }): ActionFailure {
  if (error.code === "reauthentication_needed" || error.code === "session_expired") {
    return {
      ok: false,
      error: "Confirme sua sessão entrando novamente em /auth?next=/perfil.",
    };
  }
  if (error.code === "reauthentication_not_valid" || error.code === "invalid_credentials") {
    return { ok: false, error: "A senha atual não foi confirmada." };
  }
  return { ok: false, error: "Não foi possível alterar sua senha." };
}
