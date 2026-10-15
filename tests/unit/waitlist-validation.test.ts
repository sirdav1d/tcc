import { describe, expect, it } from "vitest";
import { waitlistPayloadSchema } from "@/lib/validation/waitlist";

describe("waitlist payload validation", () => {
  it("normalizes a valid email", () => {
    expect(
      waitlistPayloadSchema.parse({
        email: "  PERSON@EXAMPLE.COM  ",
        companyWebsite: "",
      }),
    ).toEqual({ email: "person@example.com", companyWebsite: "" });
  });

  it.each([
    { email: "not-an-email", companyWebsite: "" },
    { email: new File([], "email.txt"), companyWebsite: "" },
    { email: `${"a".repeat(243)}@example.com`, companyWebsite: "" },
  ])("rejects invalid input", (payload) => {
    expect(waitlistPayloadSchema.safeParse(payload).success).toBe(false);
  });
});
