import type { CurrentActor } from "@/types/auth";
import { z } from "zod";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { AiUsageErrorPayload } from "@/types/ai-usage";
import {
  assertActorRole,
  AuthConfigurationError,
  AuthenticationRequiredError,
  AuthorizationError,
  getCurrentActor,
  ProfileProvisioningError,
} from "@/lib/auth/current-user";
import type { UserRole } from "@/types/domain";

export type ActionFailure = {
  ok: false;
  error: string;
  aiUsage?: AiUsageErrorPayload;
  issues?: ReturnType<z.ZodError["flatten"]>;
};

export async function requireActionActor(role: UserRole): Promise<CurrentActor> {
  const actor = await getCurrentActor(role);
  assertActorRole(actor, role);
  return actor;
}

export function actionValidationError(error: z.ZodError): ActionFailure {
  return { ok: false, error: "Dados inválidos.", issues: error.flatten() };
}

export function actionErrorResult(error: unknown, fallback: string): ActionFailure {
  if (error instanceof AiUsageError) return { ok: false, error: error.message, aiUsage: error.payload };
  if (error instanceof AuthenticationRequiredError) {
    return { ok: false, error: error.message };
  }

  if (error instanceof AuthorizationError) {
    return { ok: false, error: error.message };
  }

  if (error instanceof ProfileProvisioningError || error instanceof AuthConfigurationError) {
    return { ok: false, error: error.message };
  }

  return { ok: false, error: fallback };
}
