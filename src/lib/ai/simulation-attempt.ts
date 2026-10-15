import "server-only";
import { Output, streamText } from "ai";
import { z } from "zod";
import { buildSimulationSystemPrompt, buildSimulationUserPrompt } from "@/helpers/ai/prompts";
import { authorizedNarratives } from "@/helpers/ai/simulation-narrative";
import type { SimulationPersonaContext, AiTurnAdmission } from "@/types/simulation";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import type { CurrentActor } from "@/types/auth";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

const outputSchema = z.object({ leadReplyText: z.string().trim().min(1).max(4_000), feedback: z.string().trim().min(1).max(2_000) }).strict();
type Options = { preadmitted?: AiTurnAdmission; actor?: CurrentActor; abortSignal?: AbortSignal; onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void> };

export async function generateSimulationAttempt(candidate: ReturnType<typeof getLiveAiModels>[number], context: {
  input: SimulationInput; deterministic: SimulationEvaluation; personaContext: SimulationPersonaContext; options: Options;
}) {
  const { input, deterministic, personaContext, options } = context;
  const attempt = await runGuardedAiAttempt({ actor: options.actor, model: candidate.name, activity: "simulation",
    sessionId: input.sessionId, abortSignal: options.abortSignal, preadmitted: options.preadmitted }, async (signal) => {
    const started = Date.now();
    const result = streamText({ model: candidate.model, abortSignal: signal, maxRetries: 0,
      maxOutputTokens: getAiMaxOutputTokens(), output: Output.object({ schema: outputSchema }),
      system: buildSimulationSystemPrompt({ tenantConfig: input.tenantConfig, levelId: input.levelId, phase: input.phase, personaContext }),
      prompt: buildSimulationUserPrompt({ message: input.message, deterministicEvaluation: deterministic, confirmedHistory: input.confirmedHistory, revealedSummary: input.revealedSummary }),
      onError: () => undefined,
    });
    // Attach rejection handlers immediately; structured output can reject before stream exhaustion.
    const output = result.output.then((value) => ({ value }), (error: unknown) => ({ error }));
    const usage = Promise.resolve(result.totalUsage).catch(() => undefined);
    const timing: { ttfbMs: number | null } = { ttfbMs: null };
    let streamError: unknown;
    try { await measurePartialReplies(result.partialOutputStream, started, timing); }
    catch (error) { streamError = error; }
    const value = await output;
    return { value: streamError ? { error: streamError } : value, usage: await usage, ttfbMs: timing.ttfbMs };
  });
  if ("error" in attempt.value) throw attempt.value.error;
  const validated = outputSchema.parse(attempt.value.value);
  const authorized = authorizedNarratives(deterministic);
  if (!authorized.leadReplyText.includes(validated.leadReplyText) || !authorized.feedback.includes(validated.feedback)) {
    throw new Error("Provider narrative violates authorized facts.");
  }
  await options.onPartial?.({ leadReplyText: validated.leadReplyText });
  return { output: validated, usage: attempt.usage };
}

async function measurePartialReplies(stream: AsyncIterable<{ leadReplyText?: string }>, started: number, timing: { ttfbMs: number | null }) {
  let last = "";
  for await (const partial of stream) {
    const text = partial.leadReplyText;
    if (!text || text === last) continue;
    timing.ttfbMs ??= Date.now() - started;
    last = text;
    // No factual text is exposed before the complete output passes the server contract.
  }
}
