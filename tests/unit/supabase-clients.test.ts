import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  createServerClient: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));

const environmentNames = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NODE_ENV",
  "VERCEL_ENV",
] as const;
const originalEnvironment = Object.fromEntries(
  environmentNames.map((name) => [name, process.env[name]])
) as Record<(typeof environmentNames)[number], string | undefined>;

describe("Supabase server client configuration", () => {
  afterEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    restoreEnvironment();
  });

  it("prefers the publishable credential when both public credentials exist", async () => {
    setPublicConfig({
      url: "https://project.supabase.co",
      publishableKey: "publishable-key",
      anonKey: "anon-key",
    });
    const { getSupabasePublicConfig } = await import("@/lib/supabase/clients");

    expect(getSupabasePublicConfig()).toEqual({
      url: "https://project.supabase.co",
      publishableKey: "publishable-key",
    });
  });

  it("falls back to the anon credential when the publishable credential is absent", async () => {
    setPublicConfig({ url: "https://project.supabase.co", anonKey: "anon-key" });
    const { getSupabasePublicConfig } = await import("@/lib/supabase/clients");

    expect(getSupabasePublicConfig()).toEqual({
      url: "https://project.supabase.co",
      publishableKey: "anon-key",
    });
  });

  it.each([
    [undefined, "publishable-key"],
    ["https://project.supabase.co", undefined],
  ])("rejects incomplete public configuration", async (url, key) => {
    setPublicConfig({ url, publishableKey: key });
    const { getSupabasePublicConfig, hasSupabasePublicEnv } = await import(
      "@/lib/supabase/clients"
    );

    expect(hasSupabasePublicEnv()).toBe(false);
    expect(() => getSupabasePublicConfig()).toThrow();
  });

  it.each([
    ["production Node", "production", undefined, false],
    ["production Vercel", "test", "production", false],
    ["local test", "test", undefined, true],
  ])("allows local Supabase demo only in %s", async (_, nodeEnvironment, vercelEnvironment, expected) => {
    setEnvironment("NODE_ENV", nodeEnvironment);
    setEnvironment("VERCEL_ENV", vercelEnvironment);
    const { isLocalSupabaseDemoAllowed } = await import("@/lib/supabase/clients");

    expect(isLocalSupabaseDemoAllowed()).toBe(expected);
  });

  it("adapts the Next cookie store for the Supabase server client", async () => {
    setPublicConfig({ url: "https://project.supabase.co", publishableKey: "publishable-key" });
    const cookieStore = {
      getAll: vi.fn(() => [{ name: "sb-session", value: "old" }]),
      set: vi.fn(),
    };
    const expectedClient = { auth: {} };
    mocks.cookies.mockResolvedValue(cookieStore);
    mocks.createServerClient.mockReturnValue(expectedClient);
    const { createServerSupabaseClient } = await import("@/lib/supabase/clients");

    await expect(createServerSupabaseClient()).resolves.toBe(expectedClient);
    const options = mocks.createServerClient.mock.calls[0]?.[2] as SupabaseClientOptions;
    expect(options.cookies.getAll()).toEqual([{ name: "sb-session", value: "old" }]);
    options.cookies.setAll([
      { name: "sb-session", value: "fresh", options: { httpOnly: true } },
    ]);
    expect(cookieStore.set).toHaveBeenCalledWith("sb-session", "fresh", {
      httpOnly: true,
    });
  });

  it("does not propagate cookie writes that Server Components cannot perform", async () => {
    setPublicConfig({ url: "https://project.supabase.co", publishableKey: "publishable-key" });
    const cookieStore = {
      getAll: vi.fn(() => []),
      set: vi.fn(() => {
        throw new Error("read-only cookies");
      }),
    };
    mocks.cookies.mockResolvedValue(cookieStore);
    mocks.createServerClient.mockReturnValue({ auth: {} });
    const { createServerSupabaseClient } = await import("@/lib/supabase/clients");

    await createServerSupabaseClient();
    const options = mocks.createServerClient.mock.calls[0]?.[2] as SupabaseClientOptions;

    expect(() =>
      options.cookies.setAll([{ name: "sb-session", value: "fresh" }])
    ).not.toThrow();
  });
});

type SupabaseClientOptions = {
  cookies: {
    getAll: () => unknown[];
    setAll: (cookies: Array<{ name: string; value: string; options?: object }>) => void;
  };
};

function setPublicConfig(input: {
  url?: string;
  publishableKey?: string;
  anonKey?: string;
}) {
  setEnvironment("NEXT_PUBLIC_SUPABASE_URL", input.url);
  setEnvironment("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", input.publishableKey);
  setEnvironment("NEXT_PUBLIC_SUPABASE_ANON_KEY", input.anonKey);
}

function setEnvironment(name: (typeof environmentNames)[number], value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }

  const environment = process.env as Record<string, string | undefined>;
  environment[name] = value;
}

function restoreEnvironment() {
  environmentNames.forEach((name) => setEnvironment(name, originalEnvironment[name]));
}
