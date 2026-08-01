import type { User } from "@supabase/supabase-js";
import { demoTenant, demoUsers } from "@/constants/demo";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import type { AppUser, Tenant, UserRole } from "@/types/domain";

export type CurrentActor = {
  user: AppUser;
  tenant: Tenant;
  supabaseUserId: string | null;
  demoMode: boolean;
};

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

async function getAuthenticatedActor(): Promise<CurrentActor> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new AuthenticationRequiredError();
  }

  const profile = await getProfileFromDatabase(data.user);
  const values: Partial<NonNullable<typeof profile>> = profile ?? {};
  const { tenantId, userRole } = resolveActorIdentity(values, data.user);

  if (!tenantId || !userRole) {
    throw new ProfileProvisioningError();
  }

  return {
    user: buildAppUser(values, data.user, tenantId, userRole),
    tenant: buildTenant(values, tenantId),
    supabaseUserId: data.user.id,
    demoMode: false,
  };
}

function resolveActorIdentity(
  profile: Partial<NonNullable<Awaited<ReturnType<typeof getProfileFromDatabase>>>>,
  user: User
) {
  const appMetadata = readAppMetadata(user);

  return {
    tenantId: valueOrFallback(profile.tenant_id, appMetadata.tenantId),
    userRole: valueOrFallback(profile.role, appMetadata.role),
  };
}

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

function readAppMetadata(user: User) {
  const metadata = user.app_metadata as {
    tenant_id?: unknown;
    tenantId?: unknown;
    role?: unknown;
  };
  const tenantId =
    typeof metadata.tenant_id === "string"
      ? metadata.tenant_id
      : typeof metadata.tenantId === "string"
        ? metadata.tenantId
        : undefined;
  const role: AppUser["role"] | undefined =
    metadata.role === "admin" || metadata.role === "sdr" ? metadata.role : undefined;

  return { tenantId, role };
}
