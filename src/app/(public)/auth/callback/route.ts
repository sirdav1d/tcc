import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AUTH_ROUTES } from "@/constants/auth";
import { resolveAuthDestination, sanitizeNextPath } from "@/helpers/auth/paths";
import { buildAuthRedirectSearch } from "@/helpers/auth/redirects";
import { getCurrentActor } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const failurePath = `${AUTH_ROUTES.signin}${buildAuthRedirectSearch(sanitizeNextPath(next), "callback")}`;
  let destination = failurePath;

  if (code) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.session && data.user) {
        const actor = await getCurrentActor();
        if (!actor.demoMode && actor.supabaseUserId === data.user.id) {
          destination = resolveAuthDestination(next, actor.user.role);
        }
      }
    } catch (error) {
      unstable_rethrow(error);
    }
  }

  return NextResponse.redirect(new URL(destination, url.origin));
}
