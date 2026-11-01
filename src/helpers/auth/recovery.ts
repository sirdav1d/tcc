import { PASSWORD_RECOVERY_WINDOW_SECONDS } from "@/constants/auth";

type AuthenticationMethod = { method: string; timestamp: number };

/**
 * True when the JWT `amr` shows a password recovery link opened within the allowed window.
 * Plain string entries (RFC 8176 form) carry no timestamp, so they cannot prove a recent recovery.
 */
export function hasRecentPasswordRecovery(amr: ReadonlyArray<AuthenticationMethod | string> | undefined, nowSeconds: number) {
  return (amr ?? []).some(
    (entry) => typeof entry !== "string" && entry.method === "recovery" && nowSeconds - entry.timestamp <= PASSWORD_RECOVERY_WINDOW_SECONDS
  );
}
