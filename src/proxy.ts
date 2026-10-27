import { SIMULATOR_PATH } from "@/constants/simulation";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getSupabasePublicConfig,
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
  if (!hasSupabasePublicEnv()) {
    return missingSupabaseResponse(request);
  }

  return authenticatedSupabaseResponse(request);
}

async function authenticatedSupabaseResponse(request: NextRequest) {
  const isProtectedPath = matchesPathPrefix(
    request.nextUrl.pathname,
    protectedPrefixes
  );
  const { url, publishableKey } = getSupabasePublicConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });

        Object.entries(headers).forEach(([key, value]) => {
          response.headers.set(key, value);
        });
      },
    },
  });

  // Optimistic check: getClaims verifies the JWT locally and refreshes an expired session; pages re-validate it.
  const { data, error } = await supabase.auth.getClaims();
  if (mustRedirectToAuth(isProtectedPath, error, data?.claims)) {
    return redirectToAuth(request);
  }

  return response;
}

function missingSupabaseResponse(request: NextRequest) {
  const isProtectedPath = matchesPathPrefix(
    request.nextUrl.pathname,
    protectedPrefixes
  );

  if (!isProtectedPath || isLocalSupabaseDemoAllowed()) {
    return NextResponse.next({ request });
  }

  return redirectToAuth(request, "configuration");
}

function mustRedirectToAuth(
  isProtectedPath: boolean,
  error: unknown,
  user: unknown
) {
  if (!isProtectedPath) return false;
  if (error) return true;
  return !user;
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
