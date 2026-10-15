import { setTimeout } from "node:timers/promises";

// Hosted Auth token bucket replenishes at 30 requests/minute. Browser logins share it.
const AUTH_REQUEST_SPACING_MS = 2_100;
const AUTH_RATE_LIMIT_ATTEMPTS = 5;
export async function authenticateWithPacing<T extends { error: { status?: number } | null }>(signIn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const result = await signIn();
    await setTimeout(AUTH_REQUEST_SPACING_MS);
    if (result.error?.status !== 429 || attempt === AUTH_RATE_LIMIT_ATTEMPTS) return result;
  }
}
