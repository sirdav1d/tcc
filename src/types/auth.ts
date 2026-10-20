import type { AppUser, Tenant } from "./domain";

export type CurrentActor = {
  user: AppUser;
  tenant: Tenant;
  supabaseUserId: string | null;
  demoMode: boolean;
};

export type AuthMode = "signin" | "signup" | "recovery";

export type AuthStatusKind =
  | "confirmation-required"
  | "recovery-requested"
  | "password-updated"
  | "expired";

export type AuthActionState = {
  status?: Exclude<AuthStatusKind, "expired">;
  preview?: true;
  error?: string;
  fieldErrors?: Partial<Record<"fullName" | "email" | "password" | "confirmPassword", string[]>>;
};
