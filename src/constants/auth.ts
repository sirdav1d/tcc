import { SIMULATOR_PATH } from "@/constants/simulation";
import type { UserRole } from "@/types/domain";

export const AUTH_ROUTES = {
  signin: "/auth",
  signup: "/auth?mode=signup",
  recovery: "/auth?mode=recovery",
  callback: "/auth/callback",
  resetPassword: "/auth/reset-password",
  passwordUpdated: "/auth/password-updated",
} as const;

export const AUTH_DEFAULT_DESTINATIONS: Record<UserRole, string> = {
  admin: "/dashboard",
  sdr: SIMULATOR_PATH,
};

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

// Value of the callback `flow` parameter that sends a recovery link to the reset page.
export const AUTH_RECOVERY_FLOW = "recovery";
// A recovery link only authorizes a password change shortly after it is opened.
export const PASSWORD_RECOVERY_WINDOW_SECONDS = 30 * 60;
