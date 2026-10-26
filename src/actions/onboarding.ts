"use server";

import { revalidatePath } from "next/cache";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { generateTenantConfigTurn } from "@/lib/ai/onboarding";
import { clearTenantConfig, updateTenantConfig } from "@/lib/supabase/mutation-store";
import { tenantConfigConversationSchema, tenantConfigDraftSchema } from "@/lib/validation/onboarding";
import { createTenantConfigDraft, toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import { COMPANY_CONTEXT_PATH, TENANT_CONFIG_AI_ERROR, TENANT_CONFIG_DELETE_ERROR } from "@/constants/tenant-config";
import { LEVEL_ZERO_AI_ERROR, LEVEL_ZERO_CONTEXT_ERROR } from "@/constants/level-zero-ai";
import { generateLevelZeroExamples } from "@/lib/ai/level-zero-examples";
import { getTenantConfig } from "@/lib/supabase/read-store";
import { recordLevelZeroExampleUsage, recordTenantConfigUsage } from "@/lib/supabase/ai-usage";
import type { LevelZeroExampleResult } from "@/types/level-zero";
import type { TenantConfigTurnResult } from "@/types/tenant-config";

export async function prepareLevelZeroExamplesAction(): Promise<LevelZeroExampleResult> {
  try {
    const actor = await requireActionActor("sdr");
    if (actor.demoMode) return { ok: false, code: "missing-context", error: LEVEL_ZERO_CONTEXT_ERROR };
    const config = await getTenantConfig(actor);
    const { usage, ...result } = await generateLevelZeroExamples(config, actor);
    await recordLevelZeroExampleUsage(actor, usage);
    if (!result.ok && result.code === "missing-context") return { ...result, canConfigure: actor.user.role === "admin" };
    return result;
  } catch (error) {
    return actionErrorResult(error, LEVEL_ZERO_AI_ERROR);
  }
}

export async function continueTenantConfigAction(input: unknown): Promise<TenantConfigTurnResult> {
  const parsed = tenantConfigConversationSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("admin");
    const config = await getTenantConfig(actor);
    const { usage, ...result } = await generateTenantConfigTurn({
      baseline: parsed.data.confirmedDraft ?? createTenantConfigDraft(config), messages: parsed.data.messages,
      ...(parsed.data.confirmedDraft && parsed.data.confirmedDeferredFields ? { baselineDeferredFields: parsed.data.confirmedDeferredFields } : {}),
    }, actor);
    await recordTenantConfigUsage(actor, usage);
    return result;
  } catch (error) {
    return actionErrorResult(error, TENANT_CONFIG_AI_ERROR);
  }
}

export async function saveTenantConfigDraftAction(input: unknown) {
  const parsed = tenantConfigDraftSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);
  const config = toSavableTenantConfig(parsed.data);
  if (!config) return { ok: false as const, error: "Ainda faltam informações no resumo. Complete os itens pendentes antes de salvar." };
  try {
    const actor = await requireActionActor("admin");
    const result = await updateTenantConfig(actor, config);
    revalidateCompanyContext();
    return { ok: true as const, ...result };
  } catch (error) {
    return actionErrorResult(error, "Não foi possível salvar. O resumo foi mantido para você tentar novamente.");
  }
}

export async function clearTenantConfigAction() {
  try {
    const actor = await requireActionActor("admin");
    const result = await clearTenantConfig(actor);
    revalidateCompanyContext();
    return { ok: true as const, ...result };
  } catch (error) {
    return actionErrorResult(error, TENANT_CONFIG_DELETE_ERROR);
  }
}

function revalidateCompanyContext() {
  revalidatePath("/dashboard");
  revalidatePath(COMPANY_CONTEXT_PATH);
  revalidatePath("/(private)", "layout");
}
