import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  hasSupabasePublicEnv: vi.fn(),
  isLocalSupabaseDemoAllowed: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));
// The real proxy client keeps the cookie propagation under test; only the SDK is mocked.
vi.mock("@/lib/supabase/clients", async (importOriginal) => ({
  createProxySupabaseClient: (await importOriginal<typeof import("@/lib/supabase/clients")>()).createProxySupabaseClient,
  hasSupabasePublicEnv: mocks.hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed: mocks.isLocalSupabaseDemoAllowed,
}));
vi.mock("next/server", () => ({
  NextResponse: {
    next: vi.fn(() => createNextResponse()),
    redirect: vi.fn((url: URL) => createRedirectResponse(url)),
  },
}));

import { proxy } from "@/proxy";

describe("proxy authentication boundary", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it.each([
    ["/", false, false, 200, undefined],
    ["/auth", false, false, 200, undefined],
    ["/simulador", false, true, 200, undefined],
    ["/validacao-tam", false, false, 200, undefined],
    [
      "/dashboard?tab=team",
      false,
      false,
      307,
      "/auth?error=configuration&next=%2Fdashboard%3Ftab%3Dteam",
    ],
  ] as const)(
    "handles %s without public Supabase configuration",
    async (path, hasPublicEnv, localDemoAllowed, expectedStatus, redirectPath) => {
      mocks.hasSupabasePublicEnv.mockReturnValue(hasPublicEnv);
      mocks.isLocalSupabaseDemoAllowed.mockReturnValue(localDemoAllowed);

      const response = await proxy(buildRequest(path) as never);

      expect(response.status).toBe(expectedStatus);
      if (redirectPath) {
        expect(response.headers.get("location")).toBe(
          `https://app.example.com${redirectPath}`
        );
      }
    }
  );

  it("redirects an anonymous protected request with its sanitized destination", async () => {
    configurePublicSupabase({ user: null });

    const response = await proxy(buildRequest("/simulador?level=2") as never);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://app.example.com/auth?next=%2Fsimulador%3Flevel%3D2"
    );
  });

  it("protects the personal profile route", async () => {
    configurePublicSupabase({ user: null });

    const response = await proxy(buildRequest("/perfil?page=2") as never);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://app.example.com/auth?next=%2Fperfil%3Fpage%3D2"
    );
  });

  it("keeps an authenticated protected response", async () => {
    configurePublicSupabase({ user: { id: "user-1" } });

    const response = await proxy(buildRequest("/simulador") as never);

    expect(response.status).toBe(200);
  });

  it("propagates refreshed Supabase cookies to the request and response", async () => {
    configurePublicSupabase({
      user: { id: "user-1" },
      onGetUser: (options) => {
        options.cookies.setAll(
          [{ name: "sb-session", value: "fresh", options: { httpOnly: true } }],
          { "x-supabase-auth": "refreshed" }
        );
      },
    });
    const request = buildRequest("/simulador");

    const response = await proxy(request as never);

    expect(request.cookies.set).toHaveBeenCalledWith("sb-session", "fresh");
    expect(response.cookies.get("sb-session")).toMatchObject({ value: "fresh" });
    expect(response.headers.get("x-supabase-auth")).toBe("refreshed");
  });

  it.each([
    ["admin", "/auth?next=%2Fvendedores", "/vendedores"],
    ["sdr", "/auth?next=%2Fdashboard", "/simulador"],
  ] as const)("sends a signed-in %s from the sign-in page straight to their area", async (role, path, destination) => {
    configurePublicSupabase({
      user: { id: "user-1" },
      role,
      onGetUser: (options) => options.cookies.setAll([{ name: "sb-session", value: "fresh", options: { httpOnly: true } }], {}),
    });

    const response = await proxy(buildRequest(path) as never);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`https://app.example.com${destination}`);
    expect(response.cookies.get("sb-session")).toMatchObject({ value: "fresh" });
  });

  it.each([
    ["/auth", null],
    ["/auth/reset-password", "admin"],
  ] as const)("keeps %s for a session the sign-in page cannot route (role %s)", async (path, role) => {
    configurePublicSupabase({ user: { id: "user-1" }, role });

    const response = await proxy(buildRequest(path) as never);

    expect(response.status).toBe(200);
  });
});

type ClientSetup = {
  user: unknown;
  role?: string | null;
  onGetUser?: (options: SupabaseClientOptions) => void;
};

type SupabaseClientOptions = {
  cookies: {
    setAll: (
      cookies: Array<{ name: string; value: string; options?: object }>,
      headers: Record<string, string>
    ) => void;
  };
};

function configurePublicSupabase({ user, role = null, onGetUser }: ClientSetup) {
  mocks.hasSupabasePublicEnv.mockReturnValue(true);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key");
  mocks.createServerClient.mockImplementation((_url, _key, options: SupabaseClientOptions) => ({
    auth: {
      getClaims: vi.fn(async () => {
        onGetUser?.(options);
        return { data: user ? { claims: { sub: (user as { id: string }).id } } : null, error: null };
      }),
    },
    from: vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role ? { role } : null, error: null }) }) }) })),
  }));
}

function buildRequest(path: string) {
  const url = new URL(path, "https://app.example.com");
  const cookieValues = new Map<string, string>();

  return {
    nextUrl: {
      pathname: url.pathname,
      search: url.search,
      searchParams: url.searchParams,
      clone: () => new URL(url),
    },
    cookies: {
      getAll: vi.fn(() => []),
      set: vi.fn((name: string, value: string) => cookieValues.set(name, value)),
    },
  };
}

function createNextResponse() {
  return createResponse(200);
}

function createRedirectResponse(url: URL) {
  const response = createResponse(307);
  response.headers.set("location", url.toString());
  return response;
}

function createResponse(status: number) {
  const cookies = new Map<string, { value: string; options?: object }>();

  return {
    status,
    headers: new Headers(),
    cookies: {
      get: (name: string) => cookies.get(name),
      getAll: () => [...cookies].map(([name, cookie]) => ({ name, value: cookie.value, ...cookie.options })),
      set: (name: string, value: string, options?: object) => {
        cookies.set(name, { value, options });
      },
    },
  };
}
