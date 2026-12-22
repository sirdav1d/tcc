import type { createProxySupabaseClient } from "@/lib/supabase/clients";
import type { UserRole } from "@/types/domain";

type ProxySupabaseClient = ReturnType<typeof createProxySupabaseClient>["supabase"];

/** App role of the signed-in user, read with the proxy's client; null while the profile is not provisioned. */
export async function getUserRole(supabase: ProxySupabaseClient, userId: string): Promise<UserRole | null> {
  const { data } = await supabase.from("users").select("role").eq("id", userId).maybeSingle<{ role: UserRole | null }>();
  return data?.role ?? null;
}
