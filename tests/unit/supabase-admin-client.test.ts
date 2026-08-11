import { afterEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

describe("Supabase administrative client", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    restoreEnv("NEXT_PUBLIC_SUPABASE_URL", originalUrl);
    restoreEnv("SUPABASE_SERVICE_ROLE_KEY", originalServiceRoleKey);
  });

  it("creates a stateless server client with the service-role credential", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-secret";
    const expectedClient = { rpc: vi.fn() };
    createClient.mockReturnValue(expectedClient);

    const { createAdminSupabaseClient } = await import(
      "@/lib/supabase/admin-client"
    );

    expect(createAdminSupabaseClient()).toBe(expectedClient);
    expect(createClient).toHaveBeenCalledWith(
      "https://project.supabase.co",
      "service-role-secret",
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );
  });

  it("rejects a missing administrative credential instead of falling back to public access", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const { createAdminSupabaseClient } = await import(
      "@/lib/supabase/admin-client"
    );

    expect(() => createAdminSupabaseClient()).toThrow(
      "Supabase administrativo não configurado no servidor."
    );
    expect(createClient).not.toHaveBeenCalled();
  });
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }

  process.env[name] = value;
}
