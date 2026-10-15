import { demoJourney, demoTenantConfig } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { summarizeTenantConfigAuditFields } from "@/helpers/tenant-config/audit";
import type { CurrentActor } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
} from "@/lib/supabase/clients";
import type {
  GameLevelId,
  GamePhase,
  TenantConfig,
  TenantConfigAuditEntry,
  UserJourney,
} from "@/types/domain";

export type TenantConfigRow = {
  id: string;
  tenant_id: string;
  sales_framework: string;
  ideal_customer_profile: string;
  product_pain_points: unknown;
  common_objections: unknown;
  average_ticket: number | string;
  market: string;
  decision_criteria: unknown;
  updated_at: string;
};

type TenantConfigAuditRow = {
  id: string;
  tenant_id: string;
  user_id: string | null;
  previous_config: unknown;
  next_config: unknown;
  created_at: string;
};

type JourneyRow = {
  id: string;
  user_id: string;
  current_level: number;
  phase: GamePhase;
  boss_fights_unlocked: unknown;
  recovery_wins_needed: number;
  consecutive_simulation_wins: number;
  completed_levels: unknown;
};

export async function getTenantConfig(actor: CurrentActor): Promise<TenantConfig> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { ...demoTenantConfig, tenantId: actor.tenant.id };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("tenant_config")
    .select(
      "id, tenant_id, sales_framework, ideal_customer_profile, product_pain_points, common_objections, average_ticket, market, decision_criteria, updated_at"
    )
    .eq("tenant_id", actor.tenant.id)
    .maybeSingle<TenantConfigRow>();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Configuração do tenant não encontrada no Supabase.");

  return mapTenantConfig(data);
}

export async function getTenantConfigAuditForActor(
  actor: CurrentActor,
  limit = 8
): Promise<TenantConfigAuditEntry[]> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return [
      {
        id: "audit-demo-1",
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        changedFields: ["ICP", "Dores do produto", "Objeções comuns"],
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: "audit-demo-2",
        tenantId: actor.tenant.id,
        userId: actor.user.id,
        changedFields: ["Framework de vendas", "Ticket médio"],
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
    ];
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("tenant_config_audit")
    .select("id, tenant_id, user_id, previous_config, next_config, created_at")
    .eq("tenant_id", actor.tenant.id)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<TenantConfigAuditRow[]>();

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapTenantConfigAudit);
}

export async function getOrCreateUserJourney(actor: CurrentActor): Promise<UserJourney> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { ...demoJourney, userId: actor.user.id };
  }

  const supabase = await createServerSupabaseClient();
  const query = () =>
    supabase
      .from("user_journey")
      .select(
        "id, user_id, current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
      )
      .eq("tenant_id", actor.tenant.id)
      .eq("user_id", actor.user.id)
      .maybeSingle<JourneyRow>();
  const existing = await query();

  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return mapJourney(existing.data);

  const initial = createInitialJourney(actor.user.id);
  const admin = createAdminSupabaseClient();
  const { data: inserted, error } = await admin
    .from("user_journey")
    .insert({
      tenant_id: actor.tenant.id,
      user_id: actor.user.id,
      current_level: initial.currentLevel,
      phase: initial.phase,
      boss_fights_unlocked: initial.bossFightsUnlocked,
      recovery_wins_needed: initial.recoveryWinsNeeded,
      consecutive_simulation_wins: initial.consecutiveSimulationWins,
      completed_levels: initial.completedLevels,
    })
    .select(
      "id, user_id, current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
    )
    .maybeSingle<JourneyRow>();

  if (inserted) return mapJourney(inserted);
  if (error?.code !== "23505") throw new Error(error?.message ?? "Jornada não foi criada.");

  const raced = await query();
  if (raced.error) throw new Error(raced.error.message);
  if (!raced.data) throw new Error("Jornada do usuário não foi criada no Supabase.");
  return mapJourney(raced.data);
}

export async function hasRecordedSimulationTurn(actor: CurrentActor, sessionId: string, turnId: string) {
  if (actor.demoMode || !hasSupabasePublicEnv()) return false;

  const supabase = await createServerSupabaseClient();
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", actor.tenant.id)
    .eq("user_id", actor.user.id)
    .eq("session_id", sessionId)
    .eq("id", turnId);

  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export function mapTenantConfig(row: TenantConfigRow): TenantConfig {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    salesFramework: row.sales_framework,
    idealCustomerProfile: row.ideal_customer_profile,
    productPainPoints: stringArray(row.product_pain_points),
    commonObjections: stringArray(row.common_objections),
    averageTicket: Number(row.average_ticket),
    market: row.market,
    decisionCriteria: stringArray(row.decision_criteria),
    updatedAt: row.updated_at,
  };
}

function mapJourney(row: JourneyRow): UserJourney {
  return {
    id: row.id,
    userId: row.user_id,
    currentLevel: toLevelId(row.current_level),
    phase: row.phase,
    bossFightsUnlocked: {
      ...createInitialJourney(row.user_id).bossFightsUnlocked,
      ...(isRecord(row.boss_fights_unlocked) ? row.boss_fights_unlocked : {}),
    } as UserJourney["bossFightsUnlocked"],
    recoveryWinsNeeded: row.recovery_wins_needed,
    consecutiveSimulationWins: row.consecutive_simulation_wins,
    completedLevels: numberArray(row.completed_levels)
      .filter((value) => value >= 0 && value <= 5) as GameLevelId[],
  };
}

function mapTenantConfigAudit(row: TenantConfigAuditRow): TenantConfigAuditEntry {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    changedFields: summarizeTenantConfigAuditFields(row.previous_config, row.next_config),
    createdAt: row.created_at,
  };
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function numberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "number" ? item : Number(item)))
    .filter((item) => Number.isInteger(item));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toLevelId(value: number): GameLevelId {
  return value >= 0 && value <= 5 ? (value as GameLevelId) : 0;
}
