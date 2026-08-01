import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/helpers/auth/paths";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = sanitizeNextPath(url.searchParams.get("next"));

  if (code) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.exchangeCodeForSession(code);
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
