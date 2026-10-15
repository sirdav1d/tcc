"use server";

import { actionErrorResult, actionValidationError, requireActionActor } from "@/lib/auth/action-guard";
import { patchSimulationCrm, SimulationStateConflict } from "@/lib/supabase/simulation-store";
import { crmPatchSchema } from "@/lib/validation/simulation";
import type { CrmSaveResult } from "@/types/simulation-ui";

export async function recordCrmFieldAction(input: unknown): Promise<CrmSaveResult> {
  const parsed = crmPatchSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);
  try {
    const actor = await requireActionActor("sdr");
    return { ok: true, attempt: await patchSimulationCrm(actor, parsed.data) };
  } catch (error) {
    if (error instanceof SimulationStateConflict) return { ok: false, code: error.code, attempt: error.attempt };
    return actionErrorResult(error, "Não foi possível salvar o CRM.");
  }
}
