/** @param {Record<string, string | undefined>} values */
export function resolveTestTarget(values) {
  if (values.E2E_ALLOW_MUTATIONS !== "true") throw new Error("E2E_ALLOW_MUTATIONS=true is required.");
  const projectRef = values.E2E_SUPABASE_PROJECT_REF;
  if (!projectRef || !values.E2E_SUPABASE_URL) throw new Error("Explicit E2E URL and project ref are required.");
  if (!/^[a-z0-9]{20}$/.test(projectRef)) throw new Error("Invalid Supabase project ref.");
  const url = `https://${projectRef}.supabase.co`;
  if (values.E2E_SUPABASE_URL !== url || values.NEXT_PUBLIC_SUPABASE_URL !== url)
    throw new Error("E2E must target the explicitly authorized current application project.");
  for (const key of ["SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]) {
    const override = values[`E2E_${key.replace("NEXT_PUBLIC_", "")}`];
    if (override && override !== values[key]) throw new Error("E2E credentials cannot override the current project credentials.");
  }
  if (!values.SUPABASE_SERVICE_ROLE_KEY || !(values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || values.NEXT_PUBLIC_SUPABASE_ANON_KEY))
    throw new Error("Current project server and public credentials are required; local admin credentials are never a fallback.");
  return { projectRef, url };
}
