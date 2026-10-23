import type { CurrentActor } from "@/types/auth";
import type { User } from "@supabase/supabase-js";
import { cache } from "react";
import { demoTenant, demoUsers } from "@/constants/demo";
import { getProfileAvatar } from "@/helpers/profile-avatar";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import type { AppUser, Tenant, UserRole } from "@/types/domain";

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Autenticação obrigatória.");
    this.name = "AuthenticationRequiredError";
  }
}

export class AuthorizationError extends Error {
  constructor() {
    super("Acesso não autorizado.");
    this.name = "AuthorizationError";
  }
}

export class ProfileProvisioningError extends Error {
  constructor(message = "Perfil do usuário não foi provisionado no Supabase.") {
    super(message);
    this.name = "ProfileProvisioningError";
  }
}

export class AuthConfigurationError extends Error {
  constructor(message = "Variáveis públicas do Supabase são obrigatórias fora do modo demo local.") {
    super(message);
    this.name = "AuthConfigurationError";
  }
}

export async function getCurrentActor(role: AppUser["role"] = "admin"): Promise<CurrentActor> {
  if (!hasSupabasePublicEnv()) {
    return getDemoActor(role);
  }

  return getAuthenticatedActor();
}

function getDemoActor(role: AppUser["role"]): CurrentActor {
  if (!isLocalSupabaseDemoAllowed()) {
    throw new AuthConfigurationError();
  }

  return {
    user: demoUsers.find((user) => user.role === role) ?? demoUsers[0],
    tenant: demoTenant,
    supabaseUserId: null,
    demoMode: true,
  };
}

const getAuthenticatedActor = cache(async (): Promise<CurrentActor> => {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new AuthenticationRequiredError();
  }

  const profile = await getProfileFromDatabase(data.user);
  if (!profile) {
    throw new ProfileProvisioningError();
  }

  const { tenant_id: tenantId, role: userRole } = profile;

  if (!tenantId || !userRole) {
    throw new ProfileProvisioningError();
  }

  return {
    user: buildAppUser(profile, data.user, tenantId, userRole),
    tenant: buildTenant(profile, tenantId),
    supabaseUserId: data.user.id,
    demoMode: false,
  };
});

function buildAppUser(
  profile: Partial<NonNullable<Awaited<ReturnType<typeof getProfileFromDatabase>>>>,
  user: User,
  tenantId: string,
  role: UserRole
): AppUser {
  const email = valueOrFallback(profile.email, user.email ?? "unknown@example.com");
  const defaultName = user.email?.split("@")[0] ?? (role === "admin" ? "Gestor" : "SDR");

  return {
    id: user.id,
    tenantId,
    role,
    email,
    fullName: valueOrFallback(profile.full_name, defaultName),
    avatarId: getProfileAvatar(user.user_metadata?.avatar_id)?.id ?? null,
  };
}

function buildTenant(
  profile: Partial<NonNullable<Awaited<ReturnType<typeof getProfileFromDatabase>>>>,
  tenantId: string
): Tenant {
  return {
    id: tenantId,
    name: valueOrFallback(profile.tenant_name, demoTenant.name),
  };
}

function valueOrFallback<T>(value: T | null | undefined, fallback: T): T {
  return value ?? fallback;
}

export function assertActorRole(
  actor: CurrentActor,
  allowedRoles: UserRole | UserRole[]
) {
  if (actor.demoMode) return;

  const allowed = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  if (allowed.includes(actor.user.role)) return;

  if (actor.user.role === "admin" && allowed.includes("sdr")) return;

  throw new AuthorizationError();
}

type ProfileRow = {
  id: string;
  tenant_id: string;
  role: AppUser["role"];
  email: string;
  full_name: string | null;
      tenants:
    | {
        name: string;
      }
    | Array<{
        name: string;
      }>
    | null;
};

async function getProfileFromDatabase(user: User) {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("users")
    .select(
      "id, tenant_id, role, email, full_name, tenants(name)"
    )
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  if (error) {
    throw new ProfileProvisioningError("Falha ao carregar perfil do usuário no Supabase.");
  }

  if (!data) {
    return null;
  }

  const tenant = Array.isArray(data.tenants) ? data.tenants[0] : data.tenants;

  return {
    ...data,
    tenant_name: tenant?.name,
  };
}
