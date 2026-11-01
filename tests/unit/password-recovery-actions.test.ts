import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
  hasSupabasePublicEnv: vi.fn(),
  getPasswordRecoveryUserId: vi.fn(),
  redirect: vi.fn(),
  redirectSignal: new Error("redirect"),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/clients", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
  hasSupabasePublicEnv: mocks.hasSupabasePublicEnv,
}));
vi.mock("@/lib/auth/password-recovery", () => ({ getPasswordRecoveryUserId: mocks.getPasswordRecoveryUserId }));

beforeEach(() => {
  mocks.redirect.mockImplementation(() => {
    throw mocks.redirectSignal;
  });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("password recovery requests", () => {
  it.each([
    ["missing", {}],
    ["empty", { email: "" }],
    ["malformed", { email: "invalid" }],
    ["too long", { email: `${"a".repeat(243)}@example.com` }],
  ])("returns field errors for %s email without contacting Supabase", async (_description, fields) => {
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");

    const result = await requestPasswordResetAction({}, formDataFrom(fields));

    expect(result.fieldErrors?.email).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(result.status).toBeUndefined();
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it("rejects a file submitted instead of an email", async () => {
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");
    const data = new FormData();
    data.set("email", new File(["person@example.com"], "email.txt"));

    const result = await requestPasswordResetAction({}, data);

    expect(result.fieldErrors?.email).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it("keeps the local demo without Supabase as a preview", async () => {
    mocks.hasSupabasePublicEnv.mockReturnValue(false);
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");

    const result = await requestPasswordResetAction({}, formDataFrom({ email: "person@example.com" }));

    expect(result).toEqual({ status: "recovery-requested", preview: true });
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it("sends the recovery link to the recovery callback without keeping previous errors or extra fields", async () => {
    const auth = mockClient();
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com/ignored/path");
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");
    const data = formDataFrom({ email: "person@example.com", next: "https://attacker.example", password: "secret-value" });

    const result = await requestPasswordResetAction({ error: "previous failure", fieldErrors: { email: ["invalid"] } }, data);

    expect(auth.resetPasswordForEmail).toHaveBeenCalledExactlyOnceWith("person@example.com", {
      redirectTo: "https://app.example.com/auth/callback?flow=recovery",
    });
    expect(result).toEqual({ status: "recovery-requested" });
  });

  it("asks to wait on rate limits with a message distinct from other failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com");
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");
    const data = formDataFrom({ email: "person@example.com" });

    mockClient({ resetError: { code: "over_email_send_rate_limit", message: "rate limited" } });
    const limited = await requestPasswordResetAction({}, data);
    mockClient({ resetError: { code: "email_address_not_authorized", message: "not authorized" } });
    const failed = await requestPasswordResetAction({}, data);

    expect(limited).toEqual({ error: expect.any(String) });
    expect(failed).toEqual({ error: expect.any(String) });
    expect(limited.error).not.toBe(failed.error);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("person@example.com");
  });

  it("does not send a link without a configured origin in production", async () => {
    const auth = mockClient();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");

    const result = await requestPasswordResetAction({}, formDataFrom({ email: "person@example.com" }));

    expect(result).toEqual({ error: expect.any(String) });
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("recovered password update", () => {
  const valid = { password: "new-password", confirmPassword: "new-password" };

  it("returns field errors before checking the recovery session", async () => {
    const { updateRecoveredPasswordAction } = await import("@/actions/password-recovery");

    const result = await updateRecoveredPasswordAction({}, formDataFrom({ password: "12345678", confirmPassword: "87654321" }));

    expect(result.fieldErrors?.confirmPassword).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(mocks.getPasswordRecoveryUserId).not.toHaveBeenCalled();
  });

  it("refuses sessions that did not come from a recent recovery link", async () => {
    const auth = mockClient();
    mocks.getPasswordRecoveryUserId.mockResolvedValue(null);
    const { updateRecoveredPasswordAction } = await import("@/actions/password-recovery");

    const result = await updateRecoveredPasswordAction({}, formDataFrom(valid));

    expect(result).toEqual({ error: expect.any(String) });
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("saves the password, ends every session and confirms the update", async () => {
    const auth = mockClient();
    mocks.getPasswordRecoveryUserId.mockResolvedValue("user-1");
    const { updateRecoveredPasswordAction } = await import("@/actions/password-recovery");

    await expect(updateRecoveredPasswordAction({}, formDataFrom(valid))).rejects.toBe(mocks.redirectSignal);

    expect(auth.updateUser).toHaveBeenCalledExactlyOnceWith({ password: "new-password" });
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith();
    expect(auth.signOut.mock.invocationCallOrder[0]).toBeLessThan(mocks.redirect.mock.invocationCallOrder[0]);
    expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith("/auth/password-updated?updated=1");
  });

  it("keeps the session and maps known update failures to their own message", async () => {
    mocks.getPasswordRecoveryUserId.mockResolvedValue("user-1");
    const { updateRecoveredPasswordAction } = await import("@/actions/password-recovery");

    const known = mockClient({ updateError: { code: "same_password", message: "New password should be different" } });
    const samePassword = await updateRecoveredPasswordAction({}, formDataFrom(valid));
    mockClient({ updateError: { code: "unexpected_failure", message: "New password should be different" } });
    const unknown = await updateRecoveredPasswordAction({}, formDataFrom(valid));

    expect(samePassword).toEqual({ error: expect.any(String) });
    expect(samePassword.error).not.toBe("New password should be different");
    expect(samePassword.error).not.toBe(unknown.error);
    expect(known.signOut).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

describe("new password preview", () => {
  it.each([
    ["the minimum length", "12345678"],
    ["the maximum length", "a".repeat(128)],
    ["surrounding whitespace", "  abcdef  "],
  ])("accepts an exact matching password with %s", async (_description, password) => {
    const { previewPasswordResetAction } = await import("@/actions/password-recovery");

    await expect(previewPasswordResetAction({}, formDataFrom({
      password,
      confirmPassword: password,
      next: "https://attacker.example",
    }))).rejects.toBe(mocks.redirectSignal);

    expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith("/auth/password-updated?preview=1");
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it.each([
    ["missing password", { confirmPassword: "12345678" }, "password"],
    ["empty password", { password: "", confirmPassword: "12345678" }, "password"],
    ["short password", { password: "1234567", confirmPassword: "1234567" }, "password"],
    ["long password", { password: "a".repeat(129), confirmPassword: "a".repeat(129) }, "password"],
    ["missing confirmation", { password: "12345678" }, "confirmPassword"],
    ["different confirmation", { password: "12345678", confirmPassword: "87654321" }, "confirmPassword"],
    ["trimmed confirmation", { password: "  abcdef  ", confirmPassword: "abcdef" }, "confirmPassword"],
    ["different whitespace", { password: " password ", confirmPassword: "password  " }, "confirmPassword"],
  ] as const)("returns field errors for %s without advancing", async (_description, fields, field) => {
    const { previewPasswordResetAction } = await import("@/actions/password-recovery");

    const result = await previewPasswordResetAction({ status: "password-updated", preview: true }, formDataFrom(fields));

    expect(result.fieldErrors?.[field]).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(result.status).toBeUndefined();
    expect(result.preview).toBeUndefined();
    expect(result).not.toHaveProperty("password");
    expect(result).not.toHaveProperty("confirmPassword");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

type AuthError = { code?: string; message: string };

function mockClient(input: { resetError?: AuthError; updateError?: AuthError } = {}) {
  const auth = {
    resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: input.resetError ?? null }),
    updateUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: input.updateError ?? null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
  mocks.hasSupabasePublicEnv.mockReturnValue(true);
  mocks.createServerSupabaseClient.mockResolvedValue({ auth });
  return auth;
}

function formDataFrom(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
