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
  sdr: "/sdr",
};

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
