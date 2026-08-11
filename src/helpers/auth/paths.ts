export function sanitizeNextPath(value: unknown, fallback = "/dashboard") {
  if (typeof value !== "string") return fallback;

  const base = new URL("https://tcc.invalid");
  let candidate: URL;

  try {
    candidate = new URL(value, base);
  } catch {
    return fallback;
  }

  if (value.includes("\\") || candidate.origin !== base.origin) return fallback;
  if (!candidate.pathname.startsWith("/") || candidate.pathname.startsWith("/auth")) {
    return fallback;
  }

  return `${candidate.pathname}${candidate.search}${candidate.hash}`;
}
