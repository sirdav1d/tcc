import "server-only";
import type { CurrentActor } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import type { LevelZeroAiUsage } from "@/types/level-zero";
import type { TenantConfigAiUsage } from "@/types/tenant-config";

export async function recordLevelZeroExampleUsage(actor: CurrentActor, usage: LevelZeroAiUsage[]) {
  return recordStandaloneUsage(actor, usage, "level-zero-examples");
}

export async function recordTenantConfigUsage(actor: CurrentActor, usage: TenantConfigAiUsage[]) {
  return recordStandaloneUsage(actor, usage, "tenant-configuration");
}

async function recordStandaloneUsage(
  actor: CurrentActor,
  usage: LevelZeroAiUsage[],
  activityType: "level-zero-examples" | "tenant-configuration"
) {
  if (usage.length === 0) return;
  // Numeric usage is already committed by settle_ai_attempt before generation returns.
  const entries = usage.filter((attempt) => attempt.attemptId).map((attempt) => ({ ...attempt, id: attempt.attemptId! }));
  if (!entries.length) return;
  const supabase = createAdminSupabaseClient();
  const telemetry = await supabase.from("telemetry_xapi").insert(entries.map((entry) => ({
    tenant_id: actor.tenant.id,
    user_id: actor.user.id,
    session_id: null,
    xapi_statement: createXapiStatement({
      tenantId: actor.tenant.id, userId: actor.user.id, actorName: actor.user.fullName,
      verbId: "recorded-ai-usage", verbDisplay: "registrou uso de IA",
      objectId: `${activityType}/${entry.id}`,
      objectName: activityType === "tenant-configuration" ? "Configuração do treino da empresa" : "Exemplos personalizados do Nível 0",
      ...(activityType === "level-zero-examples" ? { levelId: 0 as const, phase: "warmup" as const } : {}),
      extensions: {
        model: entry.model, promptTokens: entry.promptTokens, completionTokens: entry.completionTokens,
        totalTokens: entry.promptTokens + entry.completionTokens, estimatedCostUsd: entry.estimatedCostUsd,
        modelLatencyMs: entry.durationMs, activityType,
      },
    }),
  })));
  if (telemetry.error) throw new Error("Falha ao registrar telemetria do treino.");
}
