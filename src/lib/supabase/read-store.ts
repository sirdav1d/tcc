import { readJourneyV2 } from "@/lib/supabase/journey-store";
import { cache } from "react";
import type { TenantConfigRow, JourneyRow } from "@/types/persistence";
import { mapTenantConfig } from "@/helpers/simulation/mapping";
import { demoTenantConfig } from "@/constants/demo";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import type { CurrentActor } from "@/types/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import {
  createServerSupabaseClient,
  hasSupabasePublicEnv,
} from "@/lib/supabase/clients";
import type {
  TenantConfig,
  UserJourney,
} from "@/types/domain";

export const getTenantConfig = cache(async (actor: CurrentActor): Promise<TenantConfig> => {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return { ...demoTenantConfig, tenantId: actor.tenant.id };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("tenant_config")
    .select(
      "id, tenant_id, sales_framework, ideal_customer_profile, product_pain_points, common_objections, average_ticket, market, decision_criteria, icp_criteria, offer_conditions, updated_at"
    )
    .eq("tenant_id", actor.tenant.id)
    .maybeSingle<TenantConfigRow>();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Configuração do tenant não encontrada no Supabase.");

  return mapTenantConfig(data);
});

export async function getOrCreateUserJourney(actor: CurrentActor): Promise<UserJourney> {
  if (actor.demoMode || !hasSupabasePublicEnv()) {
    return createInitialJourney(actor.user.id);
  }

  const supabase = await createServerSupabaseClient();
  const query = () =>
    supabase
      .from("user_journey")
      .select(
        "id, user_id, version, current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
      )
      .eq("tenant_id", actor.tenant.id)
      .eq("user_id", actor.user.id)
      .maybeSingle<JourneyRow>();
  const existing = await query();

  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return readJourneyV2(actor);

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
      "id, user_id, version, current_level, phase, boss_fights_unlocked, recovery_wins_needed, consecutive_simulation_wins, completed_levels"
    )
    .maybeSingle<JourneyRow>();

  if (inserted) return readJourneyV2(actor);
  if (error?.code !== "23505") throw new Error(error?.message ?? "Jornada não foi criada.");

  // A repeated GET can reuse the missing result during this server render.
  // The authoritative RPC reads the committed winner after the unique conflict.
  return readJourneyV2(actor);
}
