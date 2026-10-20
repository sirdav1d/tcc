import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
  hasSupabasePublicEnv: vi.fn(),
  isLocalSupabaseDemoAllowed: vi.fn(),
  redirect: vi.fn(),
  redirectSignal: new Error("redirect"),
  fetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/clients", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
  hasSupabasePublicEnv: mocks.hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed: mocks.isLocalSupabaseDemoAllowed,
}));

beforeEach(() => {
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.redirect.mockImplementation(() => {
    throw mocks.redirectSignal;
  });
});

afterEach(() => {
  expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
  expect(mocks.hasSupabasePublicEnv).not.toHaveBeenCalled();
  expect(mocks.isLocalSupabaseDemoAllowed).not.toHaveBeenCalled();
  expect(mocks.fetch).not.toHaveBeenCalled();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("password recovery preview requests", () => {
  it.each([true, false])("returns only preview state with configured env=%s", async (configured) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", configured ? "https://example.supabase.co" : undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", configured ? "preview-test-key" : undefined);
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");

    const result = await requestPasswordResetAction({}, formDataFrom({ email: "person@example.com" }));

    expect(result).toEqual({ status: "recovery-requested", preview: true });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", {}],
    ["empty", { email: "" }],
    ["malformed", { email: "invalid" }],
    ["too long", { email: `${"a".repeat(243)}@example.com` }],
  ])("returns field errors for %s email", async (_description, fields) => {
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");

    const result = await requestPasswordResetAction({}, formDataFrom(fields));

    expect(result.fieldErrors?.email).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(result.status).toBeUndefined();
    expect(result.preview).toBeUndefined();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("rejects a file submitted instead of an email", async () => {
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");
    const data = new FormData();
    data.set("email", new File(["person@example.com"], "email.txt"));

    const result = await requestPasswordResetAction({}, data);

    expect(result.fieldErrors?.email).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("repeats the preview without retaining previous form errors or submitted values", async () => {
    const { requestPasswordResetAction } = await import("@/actions/password-recovery");
    const data = formDataFrom({ email: "person@example.com", next: "https://attacker.example", password: "secret-value" });
    const previous = { error: "previous failure", fieldErrors: { email: ["invalid"] } };

    const requested = await requestPasswordResetAction(previous, data);
    const resent = await requestPasswordResetAction(requested, data);

    expect(requested).toEqual({ status: "recovery-requested", preview: true });
    expect(resent).toEqual({ status: "recovery-requested", preview: true });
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

function formDataFrom(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
