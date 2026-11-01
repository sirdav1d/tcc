import { afterEach, describe, expect, it, vi } from "vitest";
import { createServerSupabaseClientMock } from "./support/supabase";

const mocks = vi.hoisted(() => ({ createServerSupabaseClient: vi.fn() }));
vi.mock("@/lib/supabase/clients", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
  hasSupabasePublicEnv: () => true,
}));

describe("legacy PKCE callback", () => {
  afterEach(() => { vi.clearAllMocks(); vi.resetModules(); });

  it("keeps missing-code callbacks public without creating a client", async () => {
    const { GET } = await import("@/app/(public)/auth/callback/route");
    const response = await GET(request("/auth/callback?next=/simulador?level=2"));
    const url = new URL(response.headers.get("location")!);
    expect(url.pathname).toBe("/auth");
    expect(url.searchParams.has("error")).toBe(true);
    expect(url.searchParams.get("next")).toBe("/simulador?level=2");
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it.each(["exchange", "session", "user", "profile", "throw"] as const)("keeps %s failure public", async (missing) => {
    mockClient({ missing });
    const { GET } = await import("@/app/(public)/auth/callback/route");
    const response = await GET(request("/auth/callback?code=expired&next=/simulador"));
    const url = new URL(response.headers.get("location")!);
    expect(url.pathname).toBe("/auth");
    expect(url.searchParams.has("error")).toBe(true);
    expect(url.searchParams.get("next")).toBe("/simulador");
  });

  it.each([
    ["sdr", undefined, "/simulador"],
    ["sdr", "/simulador?level=2#top", "/simulador?level=2#top"],
    ["sdr", "/dashboard", "/simulador"],
    ["sdr", "https://attacker.example", "/simulador"],
    ["sdr", "/auth/callback", "/simulador"],
    ["admin", "/simulador", "/simulador"],
    ["admin", undefined, "/dashboard"],
  ] as const)("resolves %s callback with next=%s", async (role, next, target) => {
    const exchange = mockClient({ role });
    const { GET } = await import("@/app/(public)/auth/callback/route");
    const params = new URLSearchParams({ code: "one-time-code" });
    if (next) params.set("next", next);
    const response = await GET(request(`/auth/callback?${params}`));
    expect(exchange).toHaveBeenCalledWith("one-time-code");
    expect(response.headers.get("location")).toBe(`https://app.example.com${target}`);
  });

  it.each([undefined, "exchange", "throw"] as const)("lands recovery links on the reset page (failure=%s)", async (missing) => {
    const exchange = mockClient({ missing });
    const { GET } = await import("@/app/(public)/auth/callback/route");
    const response = await GET(request("/auth/callback?code=recovery-code&flow=recovery&next=/simulador"));
    expect(exchange).toHaveBeenCalledWith("recovery-code");
    expect(response.headers.get("location")).toBe("https://app.example.com/auth/reset-password");
  });

  it("sends recovery callbacks without a code to the reset page", async () => {
    const { GET } = await import("@/app/(public)/auth/callback/route");
    const response = await GET(request("/auth/callback?flow=recovery"));
    expect(response.headers.get("location")).toBe("https://app.example.com/auth/reset-password");
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });
});

function request(path: string) { return { url: new URL(path, "https://app.example.com").toString() } as never; }

function mockClient(input: { role?: "admin" | "sdr"; missing?: "exchange" | "session" | "user" | "profile" | "throw" } = {}) {
  const user = { id: "user-1", email: "sdr@example.com", app_metadata: { role: "admin" } };
  const client = createServerSupabaseClientMock({ user, profile: { data: input.missing === "profile" ? null : { id: user.id, role: input.role ?? "sdr", tenant_id: "tenant-1" }, error: null } });
  const exchangeCodeForSession = vi.fn().mockResolvedValue({ data: { user: input.missing === "user" ? null : user, session: input.missing === "session" ? null : { user } }, error: input.missing === "exchange" ? { message: "expired" } : null });
  if (input.missing === "throw") exchangeCodeForSession.mockRejectedValue(new Error("network"));
  mocks.createServerSupabaseClient.mockResolvedValue({ ...client, auth: { ...client.auth, exchangeCodeForSession } });
  return exchangeCodeForSession;
}
