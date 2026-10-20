import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema, requestPasswordResetSchema, updatePasswordSchema } from "@/lib/validation/auth";

const identity = { email: "sdr@example.com", fullName: "Pessoa SDR" };

describe("auth validation", () => {
  it.each([1, 7, 8, 128])("accepts legacy login passwords with %i characters", (length) => {
    expect(signInSchema.safeParse({ ...identity, password: "p".repeat(length) }).success).toBe(true);
  });

  it.each([0, 129])("rejects login passwords with %i characters", (length) => {
    expect(signInSchema.safeParse({ ...identity, password: "p".repeat(length) }).success).toBe(false);
  });

  it.each([[7, false], [8, true], [128, true], [129, false]])("enforces new-password length %i", (length, valid) => {
    const password = "p".repeat(length as number);
    expect(signUpSchema.safeParse({ ...identity, password }).success).toBe(valid);
    expect(updatePasswordSchema.safeParse({ password, confirmPassword: password }).success).toBe(valid);
  });

  it("rejects a different or missing reset confirmation on its own field", () => {
    const result = updatePasswordSchema.safeParse({ password: "password", confirmPassword: "different" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.flatten().fieldErrors.confirmPassword).toBeDefined();
    expect(updatePasswordSchema.safeParse({ password: "password" }).success).toBe(false);
  });

  it("preserves password whitespace and compares it exactly", () => {
    const password = " secret ";
    expect(signInSchema.parse({ ...identity, password }).password).toBe(password);
    expect(signUpSchema.parse({ ...identity, password }).password).toBe(password);
    expect(updatePasswordSchema.parse({ password, confirmPassword: password }).password).toBe(password);
    expect(updatePasswordSchema.safeParse({ password, confirmPassword: password.trim() }).success).toBe(false);
  });

  it("retains email/name boundaries and trims only the name", () => {
    expect(signUpSchema.parse({ ...identity, fullName: " Pessoa SDR ", password: "password" }).fullName).toBe("Pessoa SDR");
    expect(signUpSchema.safeParse({ ...identity, fullName: "x", password: "password" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...identity, fullName: "x".repeat(121), password: "password" }).success).toBe(false);
    const email = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`;
    expect(email.length).toBe(254);
    expect(requestPasswordResetSchema.safeParse({ email }).success).toBe(true);
    expect(requestPasswordResetSchema.safeParse({ email: `${email}e` }).success).toBe(false);
    expect(requestPasswordResetSchema.safeParse({ email: "invalid" }).success).toBe(false);
  });
});
