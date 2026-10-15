import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ persist: vi.fn() }));
vi.mock("@/lib/supabase/waitlist-store", () => ({
  persistWaitlistSignup: mocks.persist,
}));

function formData(email: string, companyWebsite = "") {
  const data = new FormData();
  data.set("email", email);
  data.set("companyWebsite", companyWebsite);
  return data;
}

describe("waitlist action", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("rejects invalid email before persistence", async () => {
    const { joinWaitlistAction } = await import("@/actions/waitlist");
    await expect(joinWaitlistAction({ status: "idle" }, formData("invalid")))
      .resolves.toEqual({ status: "invalid" });
    expect(mocks.persist).not.toHaveBeenCalled();
  });

  it("silently accepts the honeypot without persistence", async () => {
    const { joinWaitlistAction } = await import("@/actions/waitlist");
    await expect(
      joinWaitlistAction(
        { status: "idle" },
        formData("person@example.com", "bot.example"),
      ),
    ).resolves.toEqual({ status: "success" });
    expect(mocks.persist).not.toHaveBeenCalled();
  });

  it.each(["persisted", "duplicate"] as const)(
    "returns the same success for %s",
    async (mode) => {
      mocks.persist.mockResolvedValue({ mode });
      const { joinWaitlistAction } = await import("@/actions/waitlist");
      await expect(
        joinWaitlistAction(
          { status: "idle" },
          formData(" PERSON@EXAMPLE.COM "),
        ),
      ).resolves.toEqual({ status: "success" });
      expect(mocks.persist).toHaveBeenCalledWith("person@example.com");
    },
  );

  it("returns a generic error state when persistence fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.persist.mockRejectedValue(new Error("provider detail"));
    const { joinWaitlistAction } = await import("@/actions/waitlist");
    await expect(
      joinWaitlistAction({ status: "idle" }, formData("person@example.com")),
    ).resolves.toEqual({ status: "error" });
  });
});
