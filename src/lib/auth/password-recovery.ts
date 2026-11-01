import "server-only";
import { hasRecentPasswordRecovery } from "@/helpers/auth/recovery";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

/** Id of the user whose session came from a recent recovery link, read from the signed JWT. */
export async function getPasswordRecoveryUserId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  return hasRecentPasswordRecovery(data.claims.amr, Math.floor(Date.now() / 1000)) ? data.claims.sub : null;
}
