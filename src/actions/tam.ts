"use server";

import { revalidatePath } from "next/cache";
import {
  actionErrorResult,
  actionValidationError,
  requireActionActor,
} from "@/lib/auth/action-guard";
import { persistTamResponse } from "@/lib/supabase/mutation-store";
import { tamPayloadSchema } from "@/lib/validation/tam";

export async function submitTamAction(input: unknown) {
  const parsed = tamPayloadSchema.safeParse(input);
  if (!parsed.success) return actionValidationError(parsed.error);

  try {
    const actor = await requireActionActor("sdr");
    const result = await persistTamResponse(actor, parsed.data);
    revalidatePath("/validacao-tam");
    return { ok: true as const, ...result };
  } catch (error) {
    return actionErrorResult(error, "Falha ao salvar TAM.");
  }
}
