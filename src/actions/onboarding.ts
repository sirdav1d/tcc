"use server";

import { revalidatePath } from "next/cache";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { extractTenantConfigFromText } from "@/lib/ai/onboarding";
import { updateTenantConfig } from "@/lib/supabase/mutation-store";
import { onboardingExtractionPayloadSchema } from "@/lib/validation/onboarding";

export async function extractTenantConfigAction(input: unknown) {
  const parsed = onboardingExtractionPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("admin");
    const config = await extractTenantConfigFromText(parsed.data.description);

    if (!parsed.data.persist) {
      return { ok: true as const, config, persistence: { mode: "preview" as const } };
    }

    const persistence = await updateTenantConfig(actor, config);
    revalidatePath("/dashboard");
    return { ok: true as const, config: persistence.config, persistence };
  } catch (error) {
    return actionErrorResult(error, "Falha ao extrair configuração comercial.");
  }
}
