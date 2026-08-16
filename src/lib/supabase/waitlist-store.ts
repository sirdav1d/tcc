import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type WaitlistPersistenceResult = {
  mode: "persisted" | "duplicate";
};

export async function persistWaitlistSignup(
  email: string,
): Promise<WaitlistPersistenceResult> {
  const { error } = await createAdminSupabaseClient()
    .from("waitlist_signups")
    .insert({ email });

  if (!error) return { mode: "persisted" };
  if (error.code === "23505") return { mode: "duplicate" };

  throw new Error("Waitlist signup was not persisted.", { cause: error });
}
