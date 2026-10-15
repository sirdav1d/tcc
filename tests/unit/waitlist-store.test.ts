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
    await expect(persistWithInsertResult({ error: null })).resolves.toEqual({
      mode: "persisted",
    });
    expect(mocks.from).toHaveBeenCalledWith("waitlist_signups");
    expect(mocks.insert).toHaveBeenCalledWith({ email: "person@example.com" });
  });

  it("treats a unique conflict as an idempotent duplicate", async () => {
    await expect(persistWithInsertResult({
      error: { code: "23505", message: "duplicate" },
    })).resolves.toEqual({
      mode: "duplicate",
    });
  });

  it("throws a sanitized server error for other failures", async () => {
    const error = await persistWithInsertResult({
      error: { code: "42501", message: "provider detail" },
    }).then(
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

async function persistWithInsertResult(result: { error: unknown }) {
  mocks.insert.mockResolvedValue(result);
  mocks.from.mockReturnValue({ insert: mocks.insert });
  mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
  const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

  return persistWaitlistSignup("person@example.com");
}
