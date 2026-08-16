import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminSupabaseClient: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/lib/supabase/admin-client", () => ({
  createAdminSupabaseClient: mocks.createAdminSupabaseClient,
}));

describe("waitlist store", () => {
  afterEach(() => vi.clearAllMocks());

  it("inserts without selecting a row", async () => {
    mocks.insert.mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
    const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

    await expect(persistWaitlistSignup("person@example.com")).resolves.toEqual({
      mode: "persisted",
    });
    expect(mocks.from).toHaveBeenCalledWith("waitlist_signups");
    expect(mocks.insert).toHaveBeenCalledWith({ email: "person@example.com" });
  });

  it("treats a unique conflict as an idempotent duplicate", async () => {
    mocks.insert.mockResolvedValue({
      error: { code: "23505", message: "duplicate" },
    });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
    const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

    await expect(persistWaitlistSignup("person@example.com")).resolves.toEqual({
      mode: "duplicate",
    });
  });

  it("throws a sanitized server error for other failures", async () => {
    mocks.insert.mockResolvedValue({
      error: { code: "42501", message: "provider detail" },
    });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
    const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

    const error = await persistWaitlistSignup("person@example.com").then(
      () => {
        throw new Error("Expected the persistence failure to be rethrown.");
      },
      (error: Error & { cause?: unknown }) => error,
    );

    expect(error.message).toBe("Waitlist signup was not persisted.");
    expect(error.message).not.toContain("provider detail");
    expect(error.cause).toBeUndefined();
  });
});
