import { INITIAL_LEAD_PATIENCE } from "@/constants/game";
import { demoTenantConfig } from "@/constants/demo";
import type { SimulationPersonaContext } from "@/helpers/game/personas";
import type { CurrentActor } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { hasSupabasePublicEnv } from "@/lib/supabase/clients";
import { mapTenantConfig, type TenantConfigRow } from "@/lib/supabase/read-store";
import {
  tenantConfigPayloadSchema,
  type TenantConfigPayload,
} from "@/lib/validation/tenant-config";
import type { CrmState, GameLevelId, GamePhase, StoredSimulationSession, SimulationHistoryMessage, UserJourney } from "@/types/domain";

export type PersistenceResult =
  | { mode: "demo" }
  | { mode: "persisted" }
  | { mode: "failed"; error: string };

export type SimulationSessionResult =
  | { mode: "demo" }
  | { mode: "persisted"; session: StoredSimulationSession }
  | { mode: "failed"; error: string };

type JourneyPayload = Pick<
  UserJourney,
  | "currentLevel"
  | "phase"
  | "bossFightsUnlocked"
  | "recoveryWinsNeeded"
  | "consecutiveSimulationWins"
  | "completedLevels"
>;

type SessionPayload = {
  phase?: GamePhase;
  currentPatience?: number;
  status?: "active" | "completed" | "game_over";
  crmState?: Partial<CrmState>;
  attemptSeed?: string;
  personaContext?: SimulationPersonaContext;
  completedAt?: string;
  expectedStateVersion?: number;
  expectedJourney?: JourneyPayload;
  messageHistory?: SimulationHistoryMessage[];
};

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

export async function saveUserJourney(actor: CurrentActor, journey: UserJourney): Promise<PersistenceResult> {
  if (actor.demoMode || !hasSupabasePublicEnv()) return { mode: "demo" };

  const { error } = await createAdminSupabaseClient().from("user_journey").upsert(
    serializeJourney(actor, journey),
    { onConflict: "tenant_id,user_id" }
  );
  return error ? { mode: "failed", error: error.message } : { mode: "persisted" };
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
): Promise<SimulationSessionResult> {
  if (actor.demoMode || !hasSupabasePublicEnv()) return { mode: "demo" };

  const supabase = createAdminSupabaseClient();
  const { error } = await supabase.from("simulation_sessions").insert(
    {
      id: input.sessionId,
      tenant_id: actor.tenant.id,
      user_id: actor.user.id,
      level_id: input.levelId,
      phase: input.phase,
      patience_start: INITIAL_LEAD_PATIENCE,
      patience_current: INITIAL_LEAD_PATIENCE,
      status: "active",
      crm_state: input.crmState ?? {},
      attempt_seed: input.attemptSeed ?? input.personaContext?.attemptSeed ?? null,
      persona_context: input.personaContext ?? {},
    }
  );
  if (error && error.code !== "23505") return { mode: "failed", error: error.message };

  const existing = await supabase.from("simulation_sessions")
    .select("id, level_id, phase, status, patience_current, crm_state, state_version, message_history, persona_context")
    .eq("id", input.sessionId)
    .eq("tenant_id", actor.tenant.id)
    .eq("user_id", actor.user.id)
    .eq("status", "active")
    .eq("level_id", input.levelId)
    .eq("phase", input.phase)
    .maybeSingle();
  return existing.data && !existing.error
    ? { mode: "persisted", session: {
        id: existing.data.id,
        levelId: existing.data.level_id,
        phase: existing.data.phase,
        status: existing.data.status,
        currentPatience: existing.data.patience_current,
        crmState: existing.data.crm_state,
        stateVersion: existing.data.state_version,
        messageHistory: existing.data.message_history,
        personaContext: existing.data.persona_context?.attemptSeed ? existing.data.persona_context : undefined,
      } }
    : { mode: "failed", error: existing.error?.message ?? "Sessão indisponível para este usuário." };
}

export async function completeLevelZero(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
  journey: JourneyPayload;
  telemetry: unknown[];
}): Promise<PersistenceResult> {
  return invokeMutationRpc("complete_level_zero", {
    p_tenant_id: input.tenantId,
    p_user_id: input.userId,
    p_session_id: input.sessionId,
    p_next_journey: serializeJourneyPayload(input.journey),
    p_telemetry: input.telemetry,
  });
}

export async function commitSimulationOutcome(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
  journey: JourneyPayload;
  session: SessionPayload;
  usage: Record<string, unknown>;
  telemetry: unknown[];
}): Promise<PersistenceResult> {
  return invokeMutationRpc("commit_simulation_outcome", {
    p_tenant_id: input.tenantId,
    p_user_id: input.userId,
    p_session_id: input.sessionId,
    p_journey: serializeJourneyPayload(input.journey),
    p_session: serializeSessionPayload(input.session),
    p_usage: input.usage,
    p_telemetry: input.telemetry,
  });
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
  name: "complete_level_zero" | "commit_simulation_outcome" | "record_crm_field_event",
  input: Record<string, unknown>
): Promise<PersistenceResult> {
  if (!hasSupabasePublicEnv()) return { mode: "demo" };
  const { error } = await createAdminSupabaseClient().rpc(name, input);
  return error ? { mode: "failed", error: error.message } : { mode: "persisted" };
}

function serializeJourney(actor: CurrentActor, journey: UserJourney) {
  return {
    tenant_id: actor.tenant.id,
    user_id: actor.user.id,
    ...serializeJourneyPayload(journey),
  };
}

function serializeJourneyPayload(journey: JourneyPayload) {
  return {
    current_level: journey.currentLevel,
    phase: journey.phase,
    boss_fights_unlocked: journey.bossFightsUnlocked,
    recovery_wins_needed: journey.recoveryWinsNeeded,
    consecutive_simulation_wins: journey.consecutiveSimulationWins,
    completed_levels: journey.completedLevels,
  };
}

function serializeSessionPayload(session: SessionPayload) {
  return {
    phase: session.phase,
    patience_current: session.currentPatience,
    status: session.status,
    crm_state: session.crmState,
    attempt_seed: session.attemptSeed,
    persona_context: session.personaContext,
    completed_at: session.completedAt,
    expected_state_version: session.expectedStateVersion,
    expected_journey: session.expectedJourney && serializeJourneyPayload(session.expectedJourney),
    message_history: session.messageHistory,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
