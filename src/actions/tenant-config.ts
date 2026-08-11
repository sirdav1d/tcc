"use server";

import { revalidatePath } from "next/cache";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { updateTenantConfig } from "@/lib/supabase/mutation-store";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";

export async function saveTenantConfigAction(input: unknown) {
  const parsed = tenantConfigPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("admin");
    const result = await updateTenantConfig(actor, parsed.data);
    revalidatePath("/dashboard");
    return { ok: true as const, ...result };
  } catch (error) {
    return actionErrorResult(error, "Falha ao salvar configuração.");
  }
}
