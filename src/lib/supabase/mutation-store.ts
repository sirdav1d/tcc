import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { EMPTY_TENANT_CONFIG_PAYLOAD } from "@/constants/tenant-config";
import type { PersistenceResult, SessionPayload } from "@/types/persistence";
import { serializeSessionPayload } from "@/helpers/simulation/mapping";
import { demoTenantConfig } from "@/constants/demo";
import type { SimulationPersonaContext } from "@/types/simulation";
import type { CurrentActor } from "@/types/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { hasSupabasePublicEnv } from "@/lib/supabase/clients";
import { mapTenantConfig } from "@/helpers/simulation/mapping";
import type { TenantConfigRow } from "@/types/persistence";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";
import type { TenantConfigPayload } from "@/types/tenant-config";
import type { CrmState, GameLevelId, GamePhase } from "@/types/domain";

export async function updateTenantConfig(actor: CurrentActor, payload: TenantConfigPayload) {
  const parsed = tenantConfigPayloadSchema.safeParse(payload);
  if (!parsed.success) throw new Error("Configuração comercial inválida.");

  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return {
      config: {
        id: demoTenantConfig.id,
        tenantId: actor.tenant.id,
        ...parsed.data,
        updatedAt: new Date().toISOString(),
      },
      auditId: null,
      mode: "demo" as const,
    };
  }

  const result = await saveTenantConfigWithAudit(actor, parsed.data);
  return { config: result.config, auditId: result.auditId, mode: "persisted" as const };
}

export async function clearTenantConfig(actor: CurrentActor) {
  if (actor.demoMode || !hasSupabasePublicEnv()) return { mode: "demo" as const, auditId: null };
  // Reuse the atomic, admin-only mutation and retain its audit and the config row identity.
  const result = await saveTenantConfigWithAudit(actor, EMPTY_TENANT_CONFIG_PAYLOAD);
  return { mode: "persisted" as const, auditId: result.auditId };
}

async function saveTenantConfigWithAudit(
  actor: CurrentActor,
  payload: TenantConfigPayload
) {
  const supabase = createAdminSupabaseClient();
  const { data, error } = await supabase.rpc("save_tenant_config_with_audit", {
    p_tenant_id: actor.tenant.id,
    p_user_id: actor.supabaseUserId,
    p_config: {
      sales_framework: payload.salesFramework,
      ideal_customer_profile: payload.idealCustomerProfile,
      product_pain_points: payload.productPainPoints,
      common_objections: payload.commonObjections,
      average_ticket: payload.averageTicket,
      market: payload.market,
      decision_criteria: payload.decisionCriteria,
    },
  });

  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  if (!isRecord(row) || !isRecord(row.config) || typeof row.audit_id !== "string") {
    throw new Error("Configuração comercial não foi registrada atomicamente.");
  }

  return {
    config: mapTenantConfig(row.config as unknown as TenantConfigRow),
    auditId: row.audit_id,
  };
}

export async function ensureSimulationSession(
  actor: CurrentActor,
  input: {
    sessionId: string;
    levelId: GameLevelId;
    phase: GamePhase;
    currentPatience: number;
    crmState?: Partial<CrmState>;
    attemptSeed?: string;
    personaContext?: SimulationPersonaContext;
  }
): Promise<PersistenceResult> {
  if (actor.demoMode || !hasSupabasePublicEnv()) return { mode: "demo" };

  const { error } = await createAdminSupabaseClient().rpc("ensure_owned_simulation_session", {
    p_session_id: input.sessionId,
    p_tenant_id: actor.tenant.id,
    p_user_id: actor.user.id,
    p_level_id: input.levelId,
    p_phase: input.phase,
    p_current_patience: INITIAL_LEAD_PATIENCE,
    p_crm_state: input.crmState ?? {},
    p_attempt_seed: input.attemptSeed ?? input.personaContext?.attemptSeed ?? null,
    p_persona_context: input.personaContext ?? {},
  });
  return error
    ? { mode: "failed", error: "Sessão inválida ou indisponível." }
    : { mode: "persisted" };
}

export async function recordCrmFieldEvent(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
  session: SessionPayload;
  telemetry: unknown[];
}): Promise<PersistenceResult> {
  return invokeMutationRpc("record_crm_field_event", {
    p_tenant_id: input.tenantId,
    p_user_id: input.userId,
    p_session_id: input.sessionId,
    p_session: serializeSessionPayload(input.session),
    p_telemetry: input.telemetry,
  });
}

async function invokeMutationRpc(
  name: "record_crm_field_event",
  input: Record<string, unknown>
): Promise<PersistenceResult> {
  if (!hasSupabasePublicEnv()) return { mode: "demo" };
  const { error } = await createAdminSupabaseClient().rpc(name, input);
  return error ? { mode: "failed", error: error.message } : { mode: "persisted" };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
