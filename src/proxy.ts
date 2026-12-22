import { AUTH_ROUTES } from "@/constants/auth";
import { SIMULATOR_PATH } from "@/constants/simulation";
import { NextResponse, type NextRequest } from "next/server";
import {
  createProxySupabaseClient,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import { getUserRole } from "@/lib/supabase/user-role";
import { resolveAuthDestination, sanitizeNextPath } from "@/helpers/auth/paths";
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
  const claims = error ? undefined : data?.claims;
  if (isProtectedPath && !claims) {
    return redirectToAuth(request);
  }

  // A redirect from the sign-in page itself only arrives after its frame has rendered, so a session skips the page here.
  if (claims && request.nextUrl.pathname === AUTH_ROUTES.signin) {
    const role = await getUserRole(supabase, claims.sub);
    if (role) return redirectWithSession(request, resolveAuthDestination(request.nextUrl.searchParams.get("next"), role), getResponse());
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

// Carries the cookies refreshed by getClaims; otherwise the browser keeps a refresh token that was already rotated.
function redirectWithSession(request: NextRequest, destination: string, response: NextResponse) {
  const redirect = NextResponse.redirect(new URL(destination, request.nextUrl.clone()));
  response.cookies.getAll().forEach(({ name, value, ...options }) => redirect.cookies.set(name, value, options));
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|.*\\..*).*)"],
};
