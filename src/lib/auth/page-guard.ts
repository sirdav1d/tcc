import { SIMULATOR_PATH } from "@/constants/simulation";
import type { CurrentActor } from "@/types/auth";
import { redirect } from "next/navigation";
import {
  assertActorRole,
  AuthConfigurationError,
  AuthenticationRequiredError,
  AuthorizationError,
  getCurrentActor,
} from "@/lib/auth/current-user";
import { resolveAuthDestination, sanitizeNextPath } from "@/helpers/auth/paths";
import type { UserRole } from "@/types/domain";

export async function redirectAuthenticatedActor(): Promise<void> {
  let actor: CurrentActor;
  try {
    actor = await getCurrentActor();
  } catch (error) {
    if (error instanceof AuthenticationRequiredError || error instanceof AuthConfigurationError) return;
    throw error;
  }

  if (!actor.demoMode) redirect(resolveAuthDestination(undefined, actor.user.role));
}

export async function requirePageActor(
  role: UserRole,
  nextPath: string
): Promise<CurrentActor> {
  try {
    const actor = await getCurrentActor();
    assertActorRole(actor, role);
    return actor;
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      redirect(`/auth?next=${encodeURIComponent(sanitizeNextPath(nextPath))}`);
    }

    if (error instanceof AuthorizationError) {
      redirect(role === "admin" ? `${SIMULATOR_PATH}?error=forbidden` : "/dashboard?error=forbidden");
    }

    if (error instanceof AuthConfigurationError) {
      redirect(`/auth?error=configuration&next=${encodeURIComponent(sanitizeNextPath(nextPath))}`);
    }

    throw error;
  }
}

export async function requirePrivateSession(): Promise<CurrentActor> {
  try {
    return await getCurrentActor();
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      redirect("/auth?next=/dashboard");
    }

    if (error instanceof AuthConfigurationError) {
      redirect("/auth?error=configuration&next=/dashboard");
    }

    throw error;
  }
}
