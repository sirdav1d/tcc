export function buildAuthRedirectSearch(nextPath: string, error?: string) {
  const params = new URLSearchParams();

  if (error) {
    params.set("error", error);
  }

  params.set("next", nextPath);

  return `?${params.toString()}`;
}
