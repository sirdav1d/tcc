import { SIMULATOR_PATH } from "@/constants/simulation";
import { AUTH_DEFAULT_DESTINATIONS } from "@/constants/auth";
import type { UserRole } from "@/types/domain";

export function sanitizeNextPath(value: unknown, fallback = "/dashboard") {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  if (value.includes("\\") || /%(?:2f|5c|25)/i.test(value)) return fallback;

  const base = new URL("https://tcc.invalid");
  let candidate: URL;
  let pathname: string;

  try {
    candidate = new URL(value, base);
    pathname = decodeURIComponent(candidate.pathname);
  } catch {
    return fallback;
  }

  if (candidate.origin !== base.origin || pathname.startsWith("/auth")) return fallback;
  return `${candidate.pathname}${candidate.search}${candidate.hash}`;
}

export function resolveAuthDestination(next: unknown, role: UserRole): string {
  const fallback = AUTH_DEFAULT_DESTINATIONS[role];
  const candidate = sanitizeNextPath(next, fallback);
  const pathname = decodeURIComponent(new URL(candidate, "https://tcc.invalid").pathname);
  const sharedPaths = [SIMULATOR_PATH, "/perfil"];
  const allowedPaths = role === "admin"
    ? [...sharedPaths, "/dashboard", "/contexto-da-empresa", "/vendedores"]
    : sharedPaths;
  const allowed = allowedPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  return allowed ? candidate : fallback;
}
