import type { CurrentActor } from "@/types/auth";
import { NextResponse } from "next/server";
import {
  assertActorRole,
  AuthConfigurationError,
  AuthenticationRequiredError,
  AuthorizationError,
  getCurrentActor,
  ProfileProvisioningError,
} from "@/lib/auth/current-user";
import type { UserRole } from "@/types/domain";

export async function requireRouteActor(role: UserRole): Promise<CurrentActor> {
  const actor = await getCurrentActor(role);
  assertActorRole(actor, role);
  return actor;
}

export function authRouteErrorResponse(error: unknown) {
  if (error instanceof AuthenticationRequiredError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }

  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  if (error instanceof ProfileProvisioningError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  if (error instanceof AuthConfigurationError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }

  return null;
}
