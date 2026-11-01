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
vi.mock("next/navigation", async (importOriginal) => ({ ...await importOriginal<typeof import("next/navigation")>(), redirect: mocks.redirect }));
vi.mock("@/lib/supabase/clients", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
  hasSupabasePublicEnv: mocks.hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed: mocks.isLocalSupabaseDemoAllowed,
}));

describe("authentication actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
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
      signInAction({}, formDataFrom({ email: "sdr@example.com", password: "valid-password", next: "/simulador" }))
    ).rejects.toBe(mocks.redirectSignal);

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "sdr@example.com",
      password: "valid-password",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(mocks.redirect).toHaveBeenCalledWith("/simulador");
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
    expect(mocks.redirect).toHaveBeenCalledWith("/simulador");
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
    expect(result.error).not.toBe("provider unavailable");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("maps a known provider code to its own message instead of the provider text", async () => {
    mockSupabaseClient({ signInError: { message: "Invalid login credentials", code: "invalid_credentials" } });
    const { signInAction } = await import("@/actions/auth");
    const known = await signInAction({}, formDataFrom({ email: "sdr@example.com", password: "wrong-password" }));
    mockSupabaseClient({ signInError: { message: "Invalid login credentials", code: "unexpected_code" } });
    const unknown = await signInAction({}, formDataFrom({ email: "sdr@example.com", password: "wrong-password" }));

    expect(known.error).toEqual(expect.any(String));
    expect(known.error).not.toBe("Invalid login credentials");
    expect(known.error).not.toBe(unknown.error);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it.each([true, false])("previews valid signup without SDK, env checks or redirects (configured=%s)", async (hasPublicEnv) => {
    const auth = mockSupabaseClient({ hasPublicEnv });
    const { signUpAction } = await import("@/actions/auth");
    const result = await signUpAction({}, formDataFrom({ email: "sdr@example.com", password: "password", fullName: "Pessoa SDR", next: "/dashboard" }));
    expect(result).toEqual({ status: "confirmation-required", preview: true });
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
    expect(mocks.hasSupabasePublicEnv).not.toHaveBeenCalled();
    expect(mocks.isLocalSupabaseDemoAllowed).not.toHaveBeenCalled();
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("returns invalid signup fields for accessible form errors", async () => {
    mockSupabaseClient();
    const { signUpAction } = await import("@/actions/auth");
    const result = await signUpAction({}, formDataFrom({ email: "invalid", password: "short", fullName: "x" }));
    expect(result).toMatchObject({ fieldErrors: { email: expect.any(Array), password: expect.any(Array), fullName: expect.any(Array) } });
  });

  it("redirects SDR login without next using the persisted role instead of submitted metadata", async () => {
    mockSupabaseClient();
    const { signInAction } = await import("@/actions/auth");
    await expect(signInAction({}, formDataFrom({ email: "sdr@example.com", password: "x", role: "admin" }))).rejects.toBe(mocks.redirectSignal);
    expect(mocks.redirect).toHaveBeenCalledWith("/simulador");
  });

  it("allows persisted admins to visit SDR destinations", async () => {
    mockSupabaseClient({ role: "admin" });
    const { signInAction } = await import("@/actions/auth");
    await expect(signInAction({}, formDataFrom({ email: "admin@example.com", password: "x", next: "/simulador" }))).rejects.toBe(mocks.redirectSignal);
    expect(mocks.redirect).toHaveBeenCalledWith("/simulador");
  });

  it.each(["/auth", "/dashboard", "/contexto-da-empresa"])("does not send SDR login to %s", async (next) => {
    mockSupabaseClient();
    const { signInAction } = await import("@/actions/auth");
    await expect(signInAction({}, formDataFrom({ email: "sdr@example.com", password: "x", next }))).rejects.toBe(mocks.redirectSignal);
    expect(mocks.redirect).toHaveBeenCalledWith("/simulador");
  });

  it.each(["profile", "session", "user"] as const)("does not report successful login without a %s", async (missing) => {
    mockSupabaseClient({ missing });
    const { signInAction } = await import("@/actions/auth");
    expect(await signInAction({}, formDataFrom({ email: "sdr@example.com", password: "x" }))).toMatchObject({ error: expect.any(String) });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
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
  signInError?: { message: string; code?: string } | null;
  role?: "admin" | "sdr";
  missing?: "profile" | "session" | "user";
} = {}) {
  const user = { id: "user-1", email: "sdr@example.com", app_metadata: { role: "admin" } };
  const auth = {
    signInWithPassword: vi.fn().mockResolvedValue({ data: { user: input.missing === "user" ? null : user, session: input.missing === "session" ? null : { user } }, error: input.signInError ?? null }),
    getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: user.id, email: user.email, app_metadata: user.app_metadata } }, error: null }),
    signUp: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };

  mocks.hasSupabasePublicEnv.mockReturnValue(input.hasPublicEnv ?? true);
  mocks.isLocalSupabaseDemoAllowed.mockReturnValue(input.localDemoAllowed ?? false);
  const query = { select: vi.fn(() => query), eq: vi.fn(() => query), maybeSingle: vi.fn().mockResolvedValue({ data: input.missing === "profile" ? null : { id: user.id, role: input.role ?? "sdr", tenant_id: "tenant-1" }, error: null }) };
  mocks.createServerSupabaseClient.mockResolvedValue({ auth, from: vi.fn(() => query) });
  mocks.redirect.mockImplementation(() => {
    throw mocks.redirectSignal;
  });

  return auth;
}
