import type { SupabaseClient } from "@supabase/supabase-js";

type TestProfile = {
  tenantId: string;
  userId: string;
};

type TelemetryStatementRow = {
  xapi_statement: {
    context?: { extensions?: { phase?: string } };
    verb?: { id?: string };
  } | null;
};

export async function listTelemetryStatements(
  client: SupabaseClient,
  profile: TestProfile
): Promise<TelemetryStatementRow[]> {
  const { data, error } = await client
    .from("telemetry_xapi")
    .select("xapi_statement")
    .eq("tenant_id", profile.tenantId)
    .eq("user_id", profile.userId);

  if (error) throw error;
  return (data ?? []) as TelemetryStatementRow[];
}
