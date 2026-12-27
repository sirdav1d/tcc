import type { SimulationPersonaContext } from "@/types/simulation";
import type { CrmState, GamePhase } from "./domain";
export type PersistenceResult =
  | { mode: "demo" }
  | { mode: "persisted" }
  | { mode: "failed"; error: string };

export type SessionPayload = {
  phase?: GamePhase;
  status?: "active" | "completed" | "game_over";
  crmState?: Partial<CrmState>;
  attemptSeed?: string;
  personaContext?: SimulationPersonaContext;
  completedAt?: string;
};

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
  icp_criteria: unknown;
  offer_conditions?: unknown;
  updated_at: string;
};

export type JourneyRow = {
  id: string;
  user_id: string;
  version: number;
  current_level: number;
  phase: GamePhase;
  boss_fights_unlocked: unknown;
  recovery_wins_needed: number;
  consecutive_simulation_wins: number;
  completed_levels: unknown;
};
