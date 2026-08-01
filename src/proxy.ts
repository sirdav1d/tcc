import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getSupabasePublicConfig,
  hasSupabasePublicEnv,
  isLocalSupabaseDemoAllowed,
} from "@/lib/supabase/clients";
import { sanitizeNextPath } from "@/helpers/auth/paths";

const protectedPrefixes = ["/dashboard", "/sdr", "/validacao-tam"];

function matchesPathPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function proxy(request: NextRequest) {
  const isProtectedPath = matchesPathPrefix(
    request.nextUrl.pathname,
    protectedPrefixes
  );

  if (!hasSupabasePublicEnv()) {
    if (isProtectedPath && !isLocalSupabaseDemoAllowed()) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/auth";
      redirectUrl.search = `?error=configuration&next=${encodeURIComponent(
        sanitizeNextPath(`${request.nextUrl.pathname}${request.nextUrl.search}`)
      )}`;
      return NextResponse.redirect(redirectUrl);
    }

    return NextResponse.next({ request });
  }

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

  const { data, error } = await supabase.auth.getUser();
  if (isProtectedPath && (error || !data.user)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/auth";
    redirectUrl.search = `?next=${encodeURIComponent(
      sanitizeNextPath(`${request.nextUrl.pathname}${request.nextUrl.search}`)
    )}`;
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|.*\\..*).*)"],
};
