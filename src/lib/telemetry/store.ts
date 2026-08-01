import { createServerSupabaseClient, hasSupabasePublicEnv } from "@/lib/supabase/clients";
import type { TelemetryRecord } from "@/types/domain";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type PersistenceResult =
  | { mode: "demo" }
  | { mode: "persisted" }
  | { mode: "failed"; error: string };

export async function persistTelemetryRecord(
  record: TelemetryRecord
): Promise<PersistenceResult> {
  if (!hasSupabasePublicEnv()) {
    return { mode: "demo" };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("telemetry_xapi").insert({
    tenant_id: record.tenantId,
    user_id: toUuidOrNull(record.userId),
    session_id: toUuidOrNull(record.sessionId),
    xapi_statement: record.xapiStatement,
  });

  if (error) {
    return { mode: "failed", error: error.message };
  }

  return { mode: "persisted" };
}

export async function persistAiUsage(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  estimatedCostUsd?: number;
  ttfbMs?: number;
}): Promise<PersistenceResult> {
  if (!hasSupabasePublicEnv()) {
    return { mode: "demo" };
  }

  const supabase = await createServerSupabaseClient();
  const { provider, model } = splitProviderModel(input.model);

  const { data: recorded, error } = await supabase.rpc("record_ai_usage", {
    p_tenant_id: input.tenantId,
    p_user_id: toUuidOrNull(input.userId),
    p_session_id: toUuidOrNull(input.sessionId),
    p_provider: provider,
    p_model: model,
    p_ttfb_ms: input.ttfbMs,
    p_prompt_tokens: sanitizeUsageCount(input.promptTokens),
    p_completion_tokens: sanitizeUsageCount(input.completionTokens),
    p_estimated_cost_usd: input.estimatedCostUsd ?? null,
  });

  if (error) {
    return { mode: "failed", error: error.message };
  }

  if (recorded !== true) {
    return { mode: "failed", error: "Uso de IA não foi registrado." };
  }

  return { mode: "persisted" };
}

function toUuidOrNull(value: string | null | undefined) {
  return value && UUID_PATTERN.test(value) ? value : null;
}

function splitProviderModel(value: string) {
  const [provider, ...modelParts] = value.split("/");

  if (!provider || modelParts.length === 0) {
    return { provider: "unknown", model: value };
  }

  return { provider, model: modelParts.join("/") };
}

function sanitizeUsageCount(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : 0;
}
