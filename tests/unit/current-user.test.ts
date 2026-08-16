import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { createServerSupabaseClientMock } from "./support/supabase";

const authenticatedUser = {
  id: "user-1",
  email: "sdr@example.com",
  app_metadata: {
    tenant_id: "tenant-from-jwt",
    role: "admin",
  },
};

describe("getCurrentActor", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/supabase/clients");
    vi.resetModules();
  });

  it("rejects a signed-in user without a persisted profile even when JWT metadata has identity", async () => {
    mockSupabaseClient({ profile: null });
    const { getCurrentActor, ProfileProvisioningError } = await import(
      "@/lib/auth/current-user"
    );

    await expect(getCurrentActor()).rejects.toBeInstanceOf(ProfileProvisioningError);
  });

  it("uses tenant and role from the persisted profile", async () => {
    mockSupabaseClient({
      profile: {
        id: "user-1",
        tenant_id: "tenant-from-profile",
        role: "sdr",
        email: "profile@example.com",
        full_name: "Pessoa SDR",
        tenants: { name: "Tenant persistido" },
      },
    });
    const { getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).resolves.toMatchObject({
      user: {
        id: "user-1",
        tenantId: "tenant-from-profile",
        role: "sdr",
        email: "profile@example.com",
        fullName: "Pessoa SDR",
      },
      tenant: {
        id: "tenant-from-profile",
        name: "Tenant persistido",
      },
      supabaseUserId: "user-1",
      demoMode: false,
    });
  });

  it("reports profile provisioning failure when reading the persisted profile fails", async () => {
    mockSupabaseClient({ profile: null, profileError: { message: "database unavailable" } });
    const { getCurrentActor, ProfileProvisioningError } = await import(
      "@/lib/auth/current-user"
    );

    await expect(getCurrentActor()).rejects.toThrow(
      new ProfileProvisioningError("Falha ao carregar perfil do usuário no Supabase.")
    );
  });

  it("uses the local demo actor only when public Supabase env is absent and the explicit demo flag allows it", async () => {
    mockSupabaseClient({ profile: null, hasPublicEnv: false, localDemoAllowed: true });
    const { getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor("sdr")).resolves.toEqual({
      user: demoUsers[1],
      tenant: demoTenant,
      supabaseUserId: null,
      demoMode: true,
    });
  });

  it("fails closed when public Supabase env is absent outside explicitly allowed local demo mode", async () => {
    mockSupabaseClient({ profile: null, hasPublicEnv: false, localDemoAllowed: false });
    const { AuthConfigurationError, getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).rejects.toBeInstanceOf(AuthConfigurationError);
  });

  it("requires a Supabase user before reading the profile", async () => {
    mockSupabaseClient({ profile: null, user: null });
    const { AuthenticationRequiredError, getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).rejects.toBeInstanceOf(AuthenticationRequiredError);
  });

  it("treats an authentication provider error as an unauthenticated request", async () => {
    mockSupabaseClient({
      profile: null,
      userError: { message: "invalid token details" },
    });
    const { AuthenticationRequiredError, getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).rejects.toBeInstanceOf(AuthenticationRequiredError);
  });

  it.each([
    {
      name: "tenant",
      profile: {
        id: "user-1",
        tenant_id: "",
        role: "admin",
        email: "profile@example.com",
        full_name: "Admin",
        tenants: null,
      },
    },
    {
      name: "role",
      profile: {
        id: "user-1",
        tenant_id: "tenant-from-profile",
        role: "",
        email: "profile@example.com",
        full_name: "Admin",
        tenants: null,
      },
    },
  ])("rejects a persisted profile with an absent $name", async ({ profile }) => {
    mockSupabaseClient({ profile });
    const { getCurrentActor, ProfileProvisioningError } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).rejects.toBeInstanceOf(ProfileProvisioningError);
  });

  it("normalizes the array tenant relation and falls back to the authenticated email prefix for a blank profile name", async () => {
    mockSupabaseClient({
      profile: {
        id: "user-1",
        tenant_id: "tenant-from-profile",
        role: "admin",
        email: "profile@example.com",
        full_name: null,
        tenants: [{ name: "Tenant em array" }],
      },
    });
    const { getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).resolves.toMatchObject({
      user: { fullName: "sdr", role: "admin" },
      tenant: { name: "Tenant em array" },
    });
  });

  it("uses safe identity and tenant fallbacks when optional profile data is absent", async () => {
    mockSupabaseClient({
      user: { ...authenticatedUser, email: undefined } as never,
      profile: {
        id: "user-1",
        tenant_id: "tenant-from-profile",
        role: "admin",
        email: null,
        full_name: null,
        tenants: null,
      },
    });
    const { getCurrentActor } = await import("@/lib/auth/current-user");

    await expect(getCurrentActor()).resolves.toMatchObject({
      user: { email: "unknown@example.com", fullName: "Gestor" },
      tenant: { id: "tenant-from-profile", name: demoTenant.name },
    });
  });

  it("enforces persisted roles while retaining the documented admin-to-SDR and demo exceptions", async () => {
    const { assertActorRole, AuthorizationError } = await import("@/lib/auth/current-user");
    const admin = {
      user: { ...demoUsers[0], role: "admin" as const },
      tenant: demoTenant,
      supabaseUserId: demoUsers[0].id,
      demoMode: false,
    };
    const sdr = { ...admin, user: { ...demoUsers[1], role: "sdr" as const } };

    expect(() => assertActorRole(admin, "sdr")).not.toThrow();
    expect(() => assertActorRole(sdr, ["admin", "sdr"])).not.toThrow();
    expect(() => assertActorRole(sdr, "admin")).toThrow(AuthorizationError);
    expect(() => assertActorRole({ ...sdr, demoMode: true }, "admin")).not.toThrow();
  });
});

function mockSupabaseClient({
  profile,
  profileError = null,
  user = authenticatedUser,
  userError = null,
  hasPublicEnv = true,
  localDemoAllowed = false,
}: {
  profile: Record<string, unknown> | null;
  profileError?: { message: string } | null;
  user?: typeof authenticatedUser | null;
  userError?: { message: string } | null;
  hasPublicEnv?: boolean;
  localDemoAllowed?: boolean;
}) {
  const client = createServerSupabaseClientMock({
    profile: { data: profile, error: profileError },
    user,
    userError,
  });

  vi.doMock("@/lib/supabase/clients", () => ({
    createServerSupabaseClient: vi.fn().mockResolvedValue(client),
    hasSupabasePublicEnv: vi.fn(() => hasPublicEnv),
    isLocalSupabaseDemoAllowed: vi.fn(() => localDemoAllowed),
  }));
}
