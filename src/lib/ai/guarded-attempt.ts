import type { AiTurnAdmission } from "@/types/simulation";
import type { CurrentActor } from "@/types/auth";
import "server-only";
import { NoObjectGeneratedError } from "ai";
import { AI_ATTEMPT_TIMEOUT_MS } from "@/constants/ai-usage";
import { estimateAiCostUsd } from "@/helpers/ai/costs";
import { getCurrentActor } from "@/lib/auth/current-user";
import { admitAiAttempt, assertUsageActor, cancelUninvokedAiAttempt, markAiAttemptUncertain, settleAiAttempt } from "@/lib/supabase/ai-attempts";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { AiActivity, AiAttemptUsage } from "@/types/ai-usage";

type TokenUsage = { inputTokens?: number; outputTokens?: number } | undefined;
type AttemptOptions = { preadmitted?: AiTurnAdmission; actor?: CurrentActor; model: string; activity: AiActivity; sessionId?: string; abortSignal?: AbortSignal };
type AttemptResult<T> = { value: T; usage: TokenUsage; ttfbMs?: number | null };

export async function runGuardedAiAttempt<T>(options: AttemptOptions,
  invoke: (signal: AbortSignal) => Promise<AttemptResult<T>>
): Promise<{ value: T; usage: AiAttemptUsage }> {
  options.abortSignal?.throwIfAborted();
  const actor = options.actor ?? await getCurrentActor("sdr");
  const context = { ...options, actor, attemptId: options.preadmitted?.attemptId ?? crypto.randomUUID() };
  assertUsageActor(actor);
  if (options.preadmitted && options.preadmitted.model !== options.model) {
    await cancelUninvokedAiAttempt({ ...context, model: options.preadmitted.model });
    throw new AiUsageError("ai-usage-unavailable");
  }
  if (!options.preadmitted) await admitOrCancel(context);
  const started = Date.now();
  const timeout = AbortSignal.timeout(AI_ATTEMPT_TIMEOUT_MS);
  const signal = options.abortSignal ? AbortSignal.any([options.abortSignal, timeout]) : timeout;
  if (signal.aborted) {
    await cancelUninvokedAiAttempt(context);
    signal.throwIfAborted();
  }
  let result: AttemptResult<T>;
  try {
    result = await waitForProvider(invoke(signal), signal, async (late) => {
      const usage = measure(context.attemptId, options.model, late.usage, started, late.ttfbMs ?? null);
      await finishAttempt(context, usage);
    });
  } catch (error) {
    const measured = measure(context.attemptId, options.model, failedUsage(error, signal.aborted), started, null);
    await finishAttempt(context, measured);
    throw error;
  }
  const usage = measure(context.attemptId, options.model, result.usage, started, result.ttfbMs ?? null);
  await finishAttempt(context, usage);
  return { value: result.value, usage: usage! };
}

async function admitOrCancel(context: Parameters<typeof admitAiAttempt>[0]) {
  try {
    await admitAiAttempt(context);
  } catch (error) {
    if (error instanceof AiUsageError && error.code !== "ai-usage-unavailable") throw error;
    try {
      await cancelUninvokedAiAttempt(context);
    } catch {
      throw new AiUsageError("ai-usage-pending");
    }
    throw new AiUsageError("ai-usage-unavailable");
  }
}

function waitForProvider<T>(pending: Promise<AttemptResult<T>>, signal: AbortSignal,
  reconcile: (result: AttemptResult<T>) => Promise<void>
): Promise<AttemptResult<T>> {
  return new Promise((resolve, reject) => {
    let interrupted = false;
    const abort = () => { interrupted = true; reject(signal.reason); };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    pending.then((result) => {
      signal.removeEventListener("abort", abort);
      if (interrupted) void reconcile(result).catch(() => undefined);
      else resolve(result);
    }, (error: unknown) => {
      signal.removeEventListener("abort", abort);
      if (interrupted && NoObjectGeneratedError.isInstance(error)) {
        void reconcile({ value: undefined as T, usage: error.usage }).catch(() => undefined);
      } else reject(error);
    });
  });
}

async function finishAttempt(context: Parameters<typeof settleAiAttempt>[0], usage: AiAttemptUsage | null) {
  if (usage) {
    try { await settleAiAttempt(context, usage); return; }
    catch { /* Retain reservation and mark uncertain if settlement cannot be confirmed. */ }
  }
  await markAiAttemptUncertain(context);
  throw new AiUsageError("ai-usage-pending");
}

// An interrupted call may still finish and is settled when it does; a call the provider failed by itself and
// reported no usage for counts as zero, so it neither blocks the user's AI nor the next model.
function failedUsage(error: unknown, interrupted: boolean): TokenUsage {
  const reported = NoObjectGeneratedError.isInstance(error) ? error.usage : undefined;
  if (interrupted || (validCount(reported?.inputTokens) && validCount(reported?.outputTokens))) return reported;
  return { inputTokens: 0, outputTokens: 0 };
}

function measure(attemptId: string, model: string, tokens: TokenUsage, started: number, ttfbMs: number | null): AiAttemptUsage | null {
  const promptTokens = tokens?.inputTokens;
  const completionTokens = tokens?.outputTokens;
  if (!validCount(promptTokens) || !validCount(completionTokens)) return null;
  return { attemptId, model, promptTokens, completionTokens, durationMs: Date.now() - started, ttfbMs,
    estimatedCostUsd: estimateAiCostUsd({ model, promptTokens, completionTokens }) };
}

function validCount(value: number | undefined): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
