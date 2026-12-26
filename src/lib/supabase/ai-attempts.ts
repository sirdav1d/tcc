import "server-only";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { AiUsageError } from "@/lib/ai/usage-error";
import { AI_ATTEMPT_ABANDONED_GRACE_MS, AI_ATTEMPT_TIMEOUT_MS } from "@/constants/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { AiActivity, AiAttemptUsage } from "@/types/ai-usage";

type AiAttemptContext = { actor: CurrentActor; attemptId: string; model: string; activity: AiActivity; sessionId?: string };

const admissionSchema = z.discriminatedUnion("admitted", [
  z.object({ admitted: z.literal(true) }),
  z.object({ admitted: z.literal(false), code: z.enum(["ai-limit-reached", "ai-operation-active", "ai-usage-pending"]),
    limit: z.number().int().nonnegative().nullable(), used: z.number().int().nonnegative(), renewsAt: z.string().datetime({ offset: true }) }),
]);

export async function admitAiAttempt(input: AiAttemptContext) {
  assertUsageActor(input.actor);
  let admission = await requestAdmission(input);
  if (!admission.admitted && await blockedByAbandonedAttempt(input.actor, admission)) admission = await requestAdmission(input);
  if (!admission.admitted) {
    const { code, limit, used, renewsAt } = admission;
    throw new AiUsageError(code, { limit, used, renewsAt });
  }
}

async function requestAdmission(input: AiAttemptContext) {
  const { data, error } = await createAdminSupabaseClient().rpc("admit_ai_attempt", {
    ...ownership(input), p_model: input.model, p_activity: input.activity,
    p_session_id: input.sessionId ?? null, p_lease_ms: AI_ATTEMPT_TIMEOUT_MS,
  });
  const parsed = admissionSchema.safeParse(data);
  if (error || !parsed.success) throw new AiUsageError("ai-usage-unavailable");
  return parsed.data;
}

// Any refusal but the token limit may come from a call left open. True when one was released, so the caller asks again.
export async function blockedByAbandonedAttempt(actor: CurrentActor, answer: { code?: string } | null): Promise<boolean> {
  if (!answer?.code || answer.code === "ai-limit-reached") return false;
  return releaseAbandonedAiAttempt(actor);
}

// The database allows one open call per user and never closes it by itself. A server that dies in the middle of one would
// leave the user without AI for good. The tokens it spent are unknown, because the provider's answer never arrived.
export async function releaseAbandonedAiAttempt(actor: CurrentActor): Promise<boolean> {
  try {
    assertUsageActor(actor);
    const client = createAdminSupabaseClient();
    const deadline = new Date(Date.now() - AI_ATTEMPT_ABANDONED_GRACE_MS).toISOString();
    const { data: open } = await client.from("ai_generation_attempts").select("id, related_session_id")
      .eq("user_id", actor.user.id).eq("tenant_id", actor.tenant.id).in("state", ["active", "uncertain"]).lt("expires_at", deadline).maybeSingle();
    if (!open) return false;
    const owner = { p_tenant_id: actor.tenant.id, p_user_id: actor.user.id };
    const { error } = await client.rpc("cancel_uninvoked_ai_attempt", { ...owner, p_attempt_id: open.id });
    if (error) return false;
    // The clock sync also closes the message that was waiting for this call, which holds the conversation.
    if (open.related_session_id) await client.rpc("sync_simulation_clock", { ...owner, p_session_id: open.related_session_id });
    console.error("Abandoned AI attempt released.", { attemptId: open.id });
    return true;
  } catch {
    return false;
  }
}

export async function settleAiAttempt(input: AiAttemptContext, usage: AiAttemptUsage) {
  assertUsageActor(input.actor);
  const payload = { ...ownership(input), p_prompt_tokens: usage.promptTokens,
    p_completion_tokens: usage.completionTokens, p_estimated_cost_usd: usage.estimatedCostUsd,
    p_duration_ms: usage.durationMs, p_ttfb_ms: usage.ttfbMs };
  // A lost response may mean the first transaction committed. Reuse its ID and exact payload.
  for (let retry = 0; retry < 2; retry++) {
    try {
      const { error } = await createAdminSupabaseClient().rpc("settle_ai_attempt", payload);
      if (!error) return;
    } catch { /* A transport exception is also safe to retry with this exact ID. */ }
  }
  throw new AiUsageError("ai-usage-pending");
}

export async function markAiAttemptUncertain(input: AiAttemptContext) {
  // If this write fails, the durable active attempt still blocks admission after expiry.
  await Promise.resolve(createAdminSupabaseClient().rpc("mark_ai_attempt_uncertain", ownership(input))).catch(() => undefined);
}

export async function cancelUninvokedAiAttempt(input: AiAttemptContext) {
  try {
    const { error } = await createAdminSupabaseClient().rpc("cancel_uninvoked_ai_attempt", ownership(input));
    if (!error) return;
  } catch { /* A lost cleanup response cannot confirm that the reservation was cancelled. */ }
  throw new AiUsageError("ai-usage-pending");
}

export function assertUsageActor(actor: CurrentActor) {
  if (actor.demoMode || actor.supabaseUserId !== actor.user.id || actor.user.tenantId !== actor.tenant.id) {
    throw new AiUsageError("ai-usage-unavailable");
  }
}

function ownership(input: AiAttemptContext) {
  return { p_tenant_id: input.actor.tenant.id, p_user_id: input.actor.user.id, p_attempt_id: input.attemptId };
}

export function admitSimulationFallback(input: AiAttemptContext, turnId: string) {
  return admitSimulationTurnAttempt("admit_simulation_fallback", input, turnId);
}

// Level 1 reuses the model that classified the turn, so only the reply admission accepts a repeated model.
export function admitSimulationReply(input: AiAttemptContext, turnId: string) {
  return admitSimulationTurnAttempt("admit_simulation_reply", input, turnId);
}

async function admitSimulationTurnAttempt(fn: "admit_simulation_fallback" | "admit_simulation_reply", input: AiAttemptContext, turnId: string) {
  assertUsageActor(input.actor);
  const { data, error } = await createAdminSupabaseClient().rpc(fn, {
    ...ownership(input), p_turn_id: turnId, p_model: input.model, p_lease_ms: AI_ATTEMPT_TIMEOUT_MS,
  });
  const parsed = admissionSchema.safeParse(data);
  if (error || !parsed.success) throw new AiUsageError("ai-usage-unavailable");
  if (!parsed.data.admitted) throw new AiUsageError(parsed.data.code, parsed.data);
  return { turnId, attemptId: input.attemptId, model: input.model };
}
