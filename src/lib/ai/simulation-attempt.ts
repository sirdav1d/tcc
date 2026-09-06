import "server-only";
import { Output, streamText } from "ai";
import { z } from "zod";
import { buildSimulationSystemPrompt, buildSimulationUserPrompt } from "@/helpers/ai/prompts";
import type { SimulationPersonaContext } from "@/helpers/game/personas";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import type { CurrentActor } from "@/lib/auth/current-user";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

const outputSchema = z.object({ leadReplyText: z.string().trim().min(1).max(4_000), feedback: z.string().trim().min(1).max(2_000) });
type Options = { actor?: CurrentActor; abortSignal?: AbortSignal; onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void> };

export async function generateSimulationAttempt(candidate: ReturnType<typeof getLiveAiModels>[number], context: {
  input: SimulationInput; deterministic: SimulationEvaluation; personaContext: SimulationPersonaContext; options: Options;
}) {
  const { input, deterministic, personaContext, options } = context;
  const attempt = await runGuardedAiAttempt({ actor: options.actor, model: candidate.name, activity: "simulation",
    sessionId: input.sessionId, abortSignal: options.abortSignal }, async (signal) => {
    const started = Date.now();
    const result = streamText({ model: candidate.model, abortSignal: signal, maxRetries: 0,
      maxOutputTokens: getAiMaxOutputTokens(), output: Output.object({ schema: outputSchema }),
      system: buildSimulationSystemPrompt({ tenantConfig: input.tenantConfig, levelId: input.levelId, phase: input.phase, personaContext }),
      prompt: buildSimulationUserPrompt({ message: input.message, deterministicEvaluation: deterministic }),
      onError: () => undefined,
    });
    // Attach rejection handlers immediately; structured output can reject before stream exhaustion.
    const output = result.output.then((value) => ({ value }), (error: unknown) => ({ error }));
    const usage = Promise.resolve(result.totalUsage).catch(() => undefined);
    let ttfbMs: number | null = null;
    let streamError: unknown;
    try { ttfbMs = await emitPartialReplies(result.partialOutputStream, options.onPartial, started); }
    catch (error) { streamError = error; }
    const value = await output;
    return { value: streamError ? { error: streamError } : value, usage: await usage, ttfbMs };
  });
  if ("error" in attempt.value) throw attempt.value.error;
  return { output: attempt.value.value, usage: attempt.usage };
}

async function emitPartialReplies(stream: AsyncIterable<{ leadReplyText?: string }>, onPartial: Options["onPartial"], started: number) {
  let last = "";
  let ttfbMs: number | null = null;
  for await (const partial of stream) {
    const text = partial.leadReplyText;
    if (!text || text === last) continue;
    ttfbMs ??= Date.now() - started;
    last = text;
    await onPartial?.({ leadReplyText: text });
  }
  return ttfbMs;
}
