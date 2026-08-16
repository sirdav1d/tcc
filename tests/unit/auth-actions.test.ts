import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
  hasSupabasePublicEnv: vi.fn(),
  isLocalSupabaseDemoAllowed: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  redirectSignal: new Error("redirect"),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/clients", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
  hasSupabasePublicEnv: mocks.hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed: mocks.isLocalSupabaseDemoAllowed,
}));

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

describe("authentication actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    restoreAppUrl();
  });

  it.each([
    ["an invalid email", { email: "not-an-email", password: "valid-password" }],
    ["an empty password", { email: "sdr@example.com", password: "" }],
  ])("rejects sign in with %s", async (_description, fields) => {
    mockSupabaseClient();
    const { signInAction } = await import("@/actions/auth");

    const result = await signInAction({}, formDataFrom(fields));

    expect(result).toMatchObject({ error: expect.any(String) });
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it.each([
    ["an invalid email", { email: "not-an-email", password: "valid-password", fullName: "Pessoa SDR" }],
    ["an empty password", { email: "sdr@example.com", password: "", fullName: "Pessoa SDR" }],
    ["a missing full name", { email: "sdr@example.com", password: "valid-password" }],
    ["a full name longer than 120 characters", {
      email: "sdr@example.com",
      password: "valid-password",
      fullName: "a".repeat(121),
    }],
  ])("rejects sign up with %s", async (_description, fields) => {
    mockSupabaseClient();
    const { signUpAction } = await import("@/actions/auth");

    const result = await signUpAction({}, formDataFrom(fields));

    expect(result).toMatchObject({ error: expect.any(String) });
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it("signs in a valid user and redirects to the requested private path", async () => {
    const auth = mockSupabaseClient();
    const { signInAction } = await import("@/actions/auth");

    await expect(
      signInAction({}, formDataFrom({ email: "sdr@example.com", password: "valid-password", next: "/sdr" }))
    ).rejects.toBe(mocks.redirectSignal);

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "sdr@example.com",
      password: "valid-password",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(mocks.redirect).toHaveBeenCalledWith("/sdr");
  });

  it.each([
    "https://attacker.example/phish",
    "\\\\attacker.example\\phish",
  ])("sanitizes an untrusted sign-in next path", async (next) => {
    const auth = mockSupabaseClient();
    const { signInAction } = await import("@/actions/auth");

    await expect(
      signInAction(
        {},
        formDataFrom({ email: "sdr@example.com", password: "valid-password", next })
      )
    ).rejects.toBe(mocks.redirectSignal);

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "sdr@example.com",
      password: "valid-password",
    });
    expect(mocks.redirect).toHaveBeenCalledWith("/dashboard");
  });

  it("returns the provider failure from sign in without redirecting", async () => {
    const auth = mockSupabaseClient({ signInError: { message: "provider unavailable" } });
    const { signInAction } = await import("@/actions/auth");

    const result = await signInAction(
      {},
      formDataFrom({ email: "sdr@example.com", password: "valid-password" })
    );

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "sdr@example.com",
      password: "valid-password",
    });
    expect(result).toMatchObject({ error: expect.any(String) });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("signs up a valid user with the callback URL", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://app.example.com";
    const auth = mockSupabaseClient();
    const { signUpAction } = await import("@/actions/auth");

    await expect(
      signUpAction(
        {},
        formDataFrom({
          email: "sdr@example.com",
          password: "valid-password",
          fullName: "Pessoa SDR",
        })
      )
    ).rejects.toBe(mocks.redirectSignal);

    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "sdr@example.com",
        password: "valid-password",
        options: expect.objectContaining({
          emailRedirectTo: "https://app.example.com/auth/callback",
        }),
      })
    );
    expect(mocks.redirect).toHaveBeenCalledWith("/dashboard?signup=created");
  });

  it("returns the provider failure from sign up without redirecting", async () => {
    const auth = mockSupabaseClient({ signUpError: { message: "provider unavailable" } });
    const { signUpAction } = await import("@/actions/auth");

    const result = await signUpAction(
      {},
      formDataFrom({
        email: "sdr@example.com",
        password: "valid-password",
        fullName: "Pessoa SDR",
      })
    );

    expect(auth.signUp).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ error: expect.any(String) });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("signs out through Supabase when it is configured", async () => {
    const auth = mockSupabaseClient();
    const { signOutAction } = await import("@/actions/auth");

    await expect(signOutAction()).rejects.toBe(mocks.redirectSignal);

    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  it("signs out locally without creating a Supabase client when it is unconfigured", async () => {
    mockSupabaseClient({ hasPublicEnv: false });
    const { signOutAction } = await import("@/actions/auth");

    await expect(signOutAction()).rejects.toBe(mocks.redirectSignal);

    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  it("redirects to the demo dashboard when local Supabase demo is allowed", async () => {
    mockSupabaseClient({ hasPublicEnv: false, localDemoAllowed: true });
    const { signInAction } = await import("@/actions/auth");

    await expect(
      signInAction({}, formDataFrom({ email: "sdr@example.com", password: "valid-password" }))
    ).rejects.toBe(mocks.redirectSignal);

    expect(mocks.redirect).toHaveBeenCalledWith("/dashboard?auth=demo");
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it("returns a configuration failure in production without redirecting", async () => {
    mockSupabaseClient({ hasPublicEnv: false, localDemoAllowed: false });
    const { signInAction } = await import("@/actions/auth");

    const result = await signInAction(
      {},
      formDataFrom({ email: "sdr@example.com", password: "valid-password" })
    );

    expect(result).toMatchObject({ error: expect.any(String) });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });
});

function formDataFrom(fields: Record<string, string>) {
  const formData = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }

  return formData;
}

function mockSupabaseClient(input: {
  hasPublicEnv?: boolean;
  localDemoAllowed?: boolean;
  signInError?: { message: string } | null;
  signUpError?: { message: string } | null;
} = {}) {
  const auth = {
    signInWithPassword: vi.fn().mockResolvedValue({ error: input.signInError ?? null }),
    signUp: vi.fn().mockResolvedValue({ error: input.signUpError ?? null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };

  mocks.hasSupabasePublicEnv.mockReturnValue(input.hasPublicEnv ?? true);
  mocks.isLocalSupabaseDemoAllowed.mockReturnValue(input.localDemoAllowed ?? false);
  mocks.createServerSupabaseClient.mockResolvedValue({ auth });
  mocks.redirect.mockImplementation(() => {
    throw mocks.redirectSignal;
  });

  return auth;
}

function restoreAppUrl() {
  if (originalAppUrl === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL;
    return;
  }

  process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
}
