import { SIMULATOR_PATH } from "@/constants/simulation";
import { NextResponse, type NextRequest } from "next/server";
import {
  createProxySupabaseClient,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import { sanitizeNextPath } from "@/helpers/auth/paths";
import { buildAuthRedirectSearch } from "@/helpers/auth/redirects";

const protectedPrefixes = ["/dashboard", SIMULATOR_PATH, "/perfil"];

function matchesPathPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function proxy(request: NextRequest) {
  const isProtectedPath = matchesPathPrefix(request.nextUrl.pathname, protectedPrefixes);
  if (!hasSupabasePublicEnv()) {
    return missingSupabaseResponse(request, isProtectedPath);
  }

  const { supabase, getResponse } = createProxySupabaseClient(request);
  // Optimistic check: getClaims verifies the JWT locally and refreshes an expired session; pages re-validate it.
  const { data, error } = await supabase.auth.getClaims();
  if (isProtectedPath && (error || !data?.claims)) {
    return redirectToAuth(request);
  }

  return getResponse();
}

function missingSupabaseResponse(request: NextRequest, isProtectedPath: boolean) {
  if (!isProtectedPath || isLocalSupabaseDemoAllowed()) {
    return NextResponse.next({ request });
  }

  return redirectToAuth(request, "configuration");
}

function redirectToAuth(request: NextRequest, error?: string) {
  const redirectUrl = request.nextUrl.clone();
  const nextPath = sanitizeNextPath(
    `${request.nextUrl.pathname}${request.nextUrl.search}`
  );

  redirectUrl.pathname = "/auth";
  redirectUrl.search = buildAuthRedirectSearch(nextPath, error);

  return NextResponse.redirect(redirectUrl);
}

export const config = {
  matcher: ["/((?!_next/static|.*\\..*).*)"],
};
