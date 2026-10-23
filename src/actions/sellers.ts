"use server";

import { revalidatePath } from "next/cache";
import { requireActionActor, actionErrorResult } from "@/lib/auth/action-guard";
import { createCompanySeller, removeCompanySeller, SellerMutationError, updateCompanySeller } from "@/lib/supabase/sellers-mutation-store";
import { sellerDeleteSchema, sellerInputSchema, sellerUpdateSchema } from "@/lib/validation/sellers";
import { SELLERS_PATH } from "@/constants/sellers";
import type { SellerActionResult } from "@/types/sellers";
import type { z } from "zod";

export async function createSellerAction(input: unknown): Promise<SellerActionResult> {
  const parsed = sellerInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const actor = await requireActionActor("admin");
    if (actor.demoMode) return { ok: true, mode: "demo", seller: { id: crypto.randomUUID(), name: parsed.data.fullName, email: parsed.data.email } };
    const seller = await createCompanySeller(actor, parsed.data);
    revalidateSellers();
    return { ok: true, mode: "persisted", seller };
  } catch (error) { return mutationFailure(error); }
}

export async function updateSellerAction(input: unknown): Promise<SellerActionResult> {
  const parsed = sellerUpdateSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const actor = await requireActionActor("admin");
    if (actor.demoMode) return { ok: true, mode: "demo", seller: { id: parsed.data.id, name: parsed.data.fullName } };
    const result = await updateCompanySeller(actor, parsed.data);
    revalidateSellers();
    return { ok: true, mode: "persisted", ...result };
  } catch (error) { return mutationFailure(error); }
}

export async function removeSellerAction(input: unknown): Promise<SellerActionResult> {
  const parsed = sellerDeleteSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const actor = await requireActionActor("admin");
    if (actor.demoMode) return { ok: true, mode: "demo" };
    await removeCompanySeller(actor, parsed.data.id);
    revalidateSellers();
    return { ok: true, mode: "persisted" };
  } catch (error) { return mutationFailure(error); }
}

function revalidateSellers() { revalidatePath(SELLERS_PATH); revalidatePath("/dashboard"); revalidatePath("/(private)", "layout"); }
function invalidInput(error: z.ZodError): SellerActionResult {
  const fields = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  return { ok: false, error: "Confira os dados informados.", fieldErrors: { fullName: fields.fullName?.[0], email: fields.email?.[0] } };
}
function mutationFailure(error: unknown): SellerActionResult {
  if (error instanceof SellerMutationError) return { ok: false, error: error.message, fieldErrors: error.field ? { [error.field]: error.message } : undefined };
  return actionErrorResult(error, "Não foi possível concluir a operação. Tente novamente.");
}
