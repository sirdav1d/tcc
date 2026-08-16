import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
  redirect: vi.fn((url: URL) => ({
    status: 307,
    headers: new Headers({ location: url.toString() }),
  })),
}));

vi.mock("next/server", () => ({
  NextResponse: { redirect: mocks.redirect },
}));
vi.mock("@/lib/supabase/clients", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
}));

describe("auth callback route", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it("redirects a callback without a code to the default private route", async () => {
    const exchangeCodeForSession = mockSupabaseClient();
    const { GET } = await import("@/app/(public)/auth/callback/route");

    const response = await GET(buildRequest("/auth/callback"));

    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://app.example.com/dashboard");
  });

  it("exchanges a callback code before redirecting to a valid next path", async () => {
    const exchangeCodeForSession = mockSupabaseClient();
    const { GET } = await import("@/app/(public)/auth/callback/route");

    const response = await GET(buildRequest("/auth/callback?code=one-time-code&next=/sdr?level=2"));

    expect(exchangeCodeForSession).toHaveBeenCalledWith("one-time-code");
    expect(response.headers.get("location")).toBe("https://app.example.com/sdr?level=2");
  });

  it("redirects after Supabase reports a code exchange error", async () => {
    const exchangeCodeForSession = mockSupabaseClient({ error: { message: "expired code" } });
    const { GET } = await import("@/app/(public)/auth/callback/route");

    const response = await GET(buildRequest("/auth/callback?code=expired-code&next=/sdr"));

    expect(exchangeCodeForSession).toHaveBeenCalledWith("expired-code");
    expect(response.headers.get("location")).toBe("https://app.example.com/sdr");
  });

  it("sanitizes a malicious callback next destination", async () => {
    const exchangeCodeForSession = mockSupabaseClient();
    const { GET } = await import("@/app/(public)/auth/callback/route");

    const response = await GET(
      buildRequest("/auth/callback?code=one-time-code&next=https://attacker.example/phish")
    );

    expect(exchangeCodeForSession).toHaveBeenCalledWith("one-time-code");
    expect(response.headers.get("location")).toBe("https://app.example.com/dashboard");
  });
});

function buildRequest(path: string) {
  return { url: new URL(path, "https://app.example.com").toString() } as never;
}

function mockSupabaseClient(result: { error?: { message: string } | null } = {}) {
  const exchangeCodeForSession = vi.fn().mockResolvedValue({
    data: { session: null, user: null },
    error: result.error ?? null,
  });
  mocks.createServerSupabaseClient.mockResolvedValue({
    auth: { exchangeCodeForSession },
  });

  return exchangeCodeForSession;
}
