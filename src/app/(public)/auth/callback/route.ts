import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AUTH_RECOVERY_FLOW, AUTH_ROUTES } from "@/constants/auth";
import { resolveAuthDestination, sanitizeNextPath } from "@/helpers/auth/paths";
import { buildAuthRedirectSearch } from "@/helpers/auth/redirects";
import { getCurrentActor } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const recovery = url.searchParams.get("flow") === AUTH_RECOVERY_FLOW;
  let destination = initialDestination(recovery, next);

  if (code) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!recovery && !error && data.session && data.user) {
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

function initialDestination(recovery: boolean, next: string | null) {
  // Recovery always lands on the reset page, which shows the expired state when the exchange failed.
  if (recovery) return AUTH_ROUTES.resetPassword;
  return `${AUTH_ROUTES.signin}${buildAuthRedirectSearch(sanitizeNextPath(next), "callback")}`;
}
