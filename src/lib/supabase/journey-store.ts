import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { simulationJourneySchema } from "@/lib/validation/simulation";
import type { CurrentActor } from "@/types/auth";
import type { JourneyMutationResult, PhaseChangeRequest } from "@/types/journey";
import type { UserJourney } from "@/types/domain";

async function mutateJourney(actor: CurrentActor, name: string, input: Record<string, unknown>): Promise<JourneyMutationResult> {
  if (actor.demoMode || actor.supabaseUserId !== actor.user.id || actor.user.tenantId !== actor.tenant.id) throw new Error("Ator inválido.");
  const { data, error } = await createAdminSupabaseClient().rpc(name, { ...input, p_tenant_id: actor.tenant.id, p_user_id: actor.user.id });
  if (error) throw new Error("Jornada indisponível.");
  const journey = simulationJourneySchema.parse(data?.journey) as UserJourney;
  if (data.code === "state-conflict") return { ok: false, code: "state-conflict", journey };
  if (data.code || typeof data.alreadyCompleted !== "boolean") throw new Error("Resultado de jornada inválido.");
  return { ok: true, journey, alreadyCompleted: data.alreadyCompleted };
}
export async function transitionJourney(actor: CurrentActor, input: PhaseChangeRequest) {
  return mutateJourney(actor, "transition_journey_v2", { p_expected_version: input.expectedJourneyVersion, p_level_id: input.levelId, p_phase: input.phase, p_admin_override: input.adminOverride });
}
export async function completeLevelZeroV2(actor: CurrentActor, input: { sessionId: string; expectedJourneyVersion: number; telemetry: unknown[] }) {
  return mutateJourney(actor, "complete_level_zero_v2", { p_request_id: input.sessionId, p_expected_version: input.expectedJourneyVersion, p_telemetry: input.telemetry });
}

export async function completeWarmup(actor:CurrentActor,input:{levelId:number; expectedJourneyVersion:number; version:string}) {
  return mutateJourney(actor,"complete_warmup_v1",{p_level_id:input.levelId,p_expected_version:input.expectedJourneyVersion,p_rule_version:input.version});
}

export async function readJourneyV2(actor: CurrentActor): Promise<UserJourney> {
  if (actor.demoMode || actor.supabaseUserId !== actor.user.id || actor.user.tenantId !== actor.tenant.id) throw new Error("Ator inválido.");
  const { data, error } = await createAdminSupabaseClient().rpc("read_journey_v2", { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id });
  if (error) throw new Error("Jornada indisponível.");
  return simulationJourneySchema.parse(data) as UserJourney;
}
