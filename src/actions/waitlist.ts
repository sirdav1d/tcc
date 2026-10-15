"use server";

import { persistWaitlistSignup } from "@/lib/supabase/waitlist-store";
import { waitlistPayloadSchema } from "@/lib/validation/waitlist";
import type { WaitlistActionState } from "@/types/waitlist";

export async function joinWaitlistAction(
  _previousState: WaitlistActionState,
  formData: FormData,
): Promise<WaitlistActionState> {
  const companyWebsite = formData.get("companyWebsite");
  if (typeof companyWebsite === "string" && companyWebsite.trim()) {
    return { status: "success" };
  }

  const parsed = waitlistPayloadSchema.safeParse({
    email: formData.get("email"),
    companyWebsite: companyWebsite ?? "",
  });
  if (!parsed.success) return { status: "invalid" };

  try {
    await persistWaitlistSignup(parsed.data.email);
    return { status: "success" };
  } catch {
    console.error("Waitlist persistence failed.");
    return { status: "error" };
  }
}
