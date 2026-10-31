import { describe, expect, it } from "vitest";
import { PASSWORD_RECOVERY_WINDOW_SECONDS } from "@/constants/auth";
import { hasRecentPasswordRecovery } from "@/helpers/auth/recovery";

const now = 1_800_000_000;

describe("password recovery sessions", () => {
  it.each([
    ["a recovery opened now", [{ method: "recovery", timestamp: now }], true],
    ["a recovery at the window limit", [{ method: "recovery", timestamp: now - PASSWORD_RECOVERY_WINDOW_SECONDS }], true],
    ["an expired recovery", [{ method: "recovery", timestamp: now - PASSWORD_RECOVERY_WINDOW_SECONDS - 1 }], false],
    ["a password sign-in", [{ method: "password", timestamp: now }], false],
    ["a recent recovery behind a newer sign-in", [{ method: "password", timestamp: now }, { method: "recovery", timestamp: now - 60 }], true],
    ["missing methods", undefined, false],
    ["a recovery without timestamp", ["recovery"], false],
  ])("decides %s", (_description, amr, expected) => {
    expect(hasRecentPasswordRecovery(amr, now)).toBe(expected);
  });
});
