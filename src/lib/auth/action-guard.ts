import { z } from "zod";
import {
  assertActorRole,
  AuthConfigurationError,
  AuthenticationRequiredError,
  AuthorizationError,
  getCurrentActor,
  ProfileProvisioningError,
  type CurrentActor,
} from "@/lib/auth/current-user";
import type { UserRole } from "@/types/domain";

export type ActionFailure = {
  ok: false;
  error: string;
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
