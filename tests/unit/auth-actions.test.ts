import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

describe("authentication actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.doUnmock("@/lib/supabase/clients");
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
  });
});

function formDataFrom(fields: Record<string, string>) {
  const formData = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }

  return formData;
}

function mockSupabaseClient() {
  vi.doMock("@/lib/supabase/clients", () => ({
    createServerSupabaseClient: vi.fn().mockResolvedValue({
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({ error: null }),
        signUp: vi.fn().mockResolvedValue({ error: null }),
      },
    }),
    hasSupabasePublicEnv: vi.fn(() => true),
    isLocalSupabaseDemoAllowed: vi.fn(() => false),
  }));
}
