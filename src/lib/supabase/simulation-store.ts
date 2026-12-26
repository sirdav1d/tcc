import "server-only";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { blockedByAbandonedAttempt, releaseAbandonedAiAttempt } from "@/lib/supabase/ai-attempts";
import { AiUsageError } from "@/lib/ai/usage-error";
import { AI_ATTEMPT_TIMEOUT_MS } from "@/constants/ai-usage";
import type { AiUsageErrorCode } from "@/types/ai-usage";
import type { ReservedSimulationTurn, SimulationTurnReservation, SimulationPersonaContext, SimulationTurnCommit, TurnResult } from "@/types/simulation";
import { simulationTurnResultSchema, simulationJourneySchema, attemptViewSchema } from "@/lib/validation/simulation";
import type { CurrentActor } from "@/types/auth";
import type { GameLevelId } from "@/types/domain";
import type { AttemptView, CrmPatchRequest, RestartAttemptRequest, SimulationClockSyncResult, SimulationOpeningCommit, SimulationOpeningPreparation, StartAttemptRequest } from "@/types/simulation";

export class SimulationStateConflict extends Error {
  readonly code = "state-conflict";
  constructor(readonly attempt: AttemptView | null, readonly journeyVersion?: number) { super("A conversa mudou desde a sua última mensagem. Atualize a conversa para continuar."); }
}
function parseAttempt(value: unknown): AttemptView { return attemptViewSchema.parse(value) as AttemptView; }
function actorParameters(actor: CurrentActor) {
  if (actor.demoMode || actor.supabaseUserId !== actor.user.id || actor.tenant.id !== actor.user.tenantId) throw new Error("Tentativa exige ator autenticado.");
  return { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id };
}
async function invoke(actor: CurrentActor, name: string, input = {}) {
  const { data, error } = await createAdminSupabaseClient().rpc(name, { ...input, ...actorParameters(actor) });
  if (error) throw new Error("Tentativa inválida ou indisponível.");
  return data;
}
// A message interrupted by a dead server blocks the conversation until its AI call is released.
async function invokeUnblocked(actor: CurrentActor, name: string, input: object) {
  const data = await invoke(actor, name, input);
  return await blockedByAbandonedAttempt(actor, data) ? invoke(actor, name, input) : data;
}
function mutationAttempt(data: { code?: string; attempt?: unknown; journeyVersion?: number }): AttemptView {
  if (data.code === "state-conflict") throw new SimulationStateConflict(data.attempt ? parseAttempt(data.attempt) : null, data.journeyVersion);
  return parseAttempt(data.attempt);
}
export async function getActiveAttempt(actor: CurrentActor): Promise<AttemptView | null> {
  const data = await invoke(actor, "get_active_simulation_attempt");
  return data === null ? null : parseAttempt(data);
}
export async function startSimulationAttempt(actor: CurrentActor, input: StartAttemptRequest): Promise<AttemptView> {
  return mutationAttempt(await invokeUnblocked(actor, "start_simulation_attempt", startParameters(input)));
}
function startParameters(input: StartAttemptRequest) {
  return { p_request_id: input.requestId, p_expected_journey_version: input.expectedJourneyVersion, p_phase: input.phase };
}
export async function restartSimulationAttempt(actor: CurrentActor, input: RestartAttemptRequest): Promise<AttemptView> {
  return mutationAttempt(await invokeUnblocked(actor, "start_simulation_attempt", { ...startParameters(input), p_restart_session_id: input.sessionId, p_expected_state_version: input.expectedStateVersion }));
}
export async function patchSimulationCrm(actor: CurrentActor, input: CrmPatchRequest): Promise<AttemptView> {
  return mutationAttempt(await invoke(actor, "patch_simulation_crm", { p_session_id: input.sessionId, p_request_id: input.requestId, p_expected_crm_version: input.expectedCrmVersion, p_patch: input.patch }));
}
export async function syncSimulationClock(actor: CurrentActor, input: { sessionId: string }): Promise<SimulationClockSyncResult> {
  await releaseAbandonedAiAttempt(actor);
  const data = await invoke(actor, "sync_simulation_clock", { p_session_id: input.sessionId });
  return {
    attempt: parseAttempt(data.attempt),
    journey: simulationJourneySchema.parse(data.journey) as SimulationClockSyncResult["journey"],
  };
}
export async function prepareSimulationOpening(actor: CurrentActor, sessionId: string): Promise<SimulationOpeningPreparation> {
  const data = await invoke(actor, "prepare_simulation_opening", { p_session_id: sessionId });
  if (data.kind === "pending" && data.context?.scenarioSnapshot) return { kind: "pending", attempt: parseAttempt(data.attempt), context: data.context };
  return { kind: "opened", attempt: mutationAttempt(data) };
}
export async function commitSimulationOpening(actor: CurrentActor, input: SimulationOpeningCommit): Promise<AttemptView> {
  return mutationAttempt(await invoke(actor, "commit_simulation_opening", { p_session_id: input.sessionId, p_persona: input.persona, p_scenario: input.scenario, p_opening: input.opening }));
}

export async function reserveSimulationTurn(actor: CurrentActor, input: import("@/types/simulation").TurnRequest, model: string): Promise<SimulationTurnReservation> {
  const data = await invokeUnblocked(actor, "reserve_simulation_turn", { p_session_id: input.sessionId, p_request_id: input.requestId,
    p_expected_state_version: input.expectedStateVersion, p_message: input.message, p_model: model, p_lease_ms: AI_ATTEMPT_TIMEOUT_MS, // A level one decision is a line of the conversation, so the database stores it as a message.
    p_kind: input.kind === "diagnosis" ? "diagnosis" : "message" });
  checkTurnRejection(data);
  if (data.kind === "replay") return { kind: "replay" as const, result: parseTurnResult(data.result) };
  if (data.kind !== "reserved" || !data.turnId || !data.attemptId || !data.context?.scenarioSnapshot) throw new Error("Reserva indisponível.");
  parseAttempt(data.attempt); simulationJourneySchema.parse(data.journey);
  return data as ReservedSimulationTurn;
}
// The openings the player already heard at level two, most recent first, so the next case does not repeat one.
export async function getRecentLeadOpenings(actor: CurrentActor, sessionId: string): Promise<string[]> {
  const data = await invoke(actor, "get_recent_lead_openings", { p_session_id: sessionId });
  return z.array(z.string()).parse(data ?? []);
}
export async function getPreviousSimulationLead(actor: CurrentActor, input: { levelId: GameLevelId; sessionId: string }): Promise<{ name: string; disc: string } | null> {
  return await invoke(actor, "get_previous_simulation_lead", { p_level_id: input.levelId, p_session_id: input.sessionId });
}
export async function freezeSimulationPersona(actor: CurrentActor, turnId: string, persona: SimulationPersonaContext) {
  return await invoke(actor, "freeze_simulation_persona", { p_turn_id: turnId, p_persona: persona }) as SimulationPersonaContext;
}
export async function commitSimulationTurn(actor: CurrentActor, input: SimulationTurnCommit): Promise<TurnResult> {
  const data = await invoke(actor, "commit_simulation_turn", { p_turn_id: input.turnId,
    p_expected_journey_version: input.expectedJourneyVersion, p_expected_state_version: input.expectedStateVersion,
    p_terminal_outcome: input.terminalOutcome, p_evaluation: input.evaluation, p_journey: input.journey, p_pedagogy_state: input.pedagogyState, p_telemetry: input.telemetry });
  checkTurnRejection(data);
  return parseTurnResult(data.result);
}
export async function failSimulationTurn(actor: CurrentActor, turnId: string) {
  await invoke(actor, "fail_simulation_turn", { p_turn_id: turnId });
}
function parseTurnResult(data: unknown) { return simulationTurnResultSchema.parse(data) as TurnResult; }
function checkTurnRejection(data: { code?: string; attempt?: unknown; limit?: number | null; used?: number; renewsAt?: string }) {
  if (!data.code) return;
  if (["ai-limit-reached", "ai-operation-active", "ai-usage-pending"].includes(data.code)) {
    throw new AiUsageError(data.code as AiUsageErrorCode, { limit: data.limit, used: data.used, renewsAt: data.renewsAt });
  }
  throw new SimulationStateConflict(data.attempt ? parseAttempt(data.attempt) : null);
}
