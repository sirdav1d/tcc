import "server-only";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { LEAD_CASE_DEADLINE_MS } from "@/constants/ai";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
import { startingWith } from "@/lib/ai/model-routing";
import { streamStructuredOutput } from "@/lib/ai/stream-structured-output";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type {
  AiTurnAdmission,
  SimulationPersonaContext,
} from "@/types/simulation";

type Candidate = ReturnType<typeof getLiveAiModels>[number];
type Admit = (model: string) => Promise<AiTurnAdmission>;
export type ClassifyOptions = {
  actor?: CurrentActor;
  preadmitted?: AiTurnAdmission;
  admitFallback?: Admit;
  abortSignal?: AbortSignal;
  models?: Candidate[];
};
export type ReplyOptions = {
  actor?: CurrentActor;
  personaContext: SimulationPersonaContext;
  revealedFactIds: string[];
  admitReply: Admit;
  abortSignal?: AbortSignal;
  temperature?: number;
  onPartial?: LeadTextRequest["onPartial"];
};

// Lead conversations have no deterministic fallback: provider errors move to the next model and exhaustion rejects.
export async function firstModelThatSucceeds<T>(
  signal: AbortSignal | undefined,
  attempt: (candidate: Candidate, index: number) => Promise<T>,
  reservedModel?: string,
  models = getLiveAiModels(),
) {
  for (const [index, candidate] of startingWith(models, reservedModel).entries()) {
    try {
      return await attempt(candidate, index);
    } catch (error) {
      if (error instanceof AiUsageError || signal?.aborted) throw error;
      console.error("Lead AI call failed.", {
        model: candidate.name,
        errorName: error instanceof Error ? error.name : typeof error,
      });
    }
  }
  throw new Error("Lead AI unavailable");
}

// Each call has its own limit, but a long line of slow models would still hold the opening for minutes.
export function caseDeadline(): () => void {
  const giveUpAt = Date.now() + LEAD_CASE_DEADLINE_MS;
  return () => { if (Date.now() > giveUpAt) throw new Error("Lead case out of time"); };
}

type LeadTextRequest = {
  actor?: CurrentActor;
  sessionId?: string;
  preadmitted?: AiTurnAdmission;
  abortSignal?: AbortSignal;
  system: string;
  prompt: string;
  maxOutputTokens?: number;
  temperature?: number;
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
};

export async function streamLeadText<
  S extends z.ZodType<{ leadReplyText: string }>,
>(candidate: Candidate, schema: S, request: LeadTextRequest) {
  const attempt = await runGuardedAiAttempt(
    {
      actor: request.actor,
      model: candidate.name,
      activity: "simulation",
      sessionId: request.sessionId,
      abortSignal: request.abortSignal,
      preadmitted: request.preadmitted,
    },
    async (signal) =>
      streamStructuredOutput({
        candidate,
        system: request.system,
        prompt: request.prompt,
        schema,
        signal,
        maxOutputTokens: request.maxOutputTokens,
        temperature: request.temperature,
        onPartial: request.onPartial,
      }),
  );
  // The failure is raised only after the attempt was settled with the usage the provider reported.
  if ("error" in attempt.value) throw attempt.value.error;
  return {
    ...schema.parse(attempt.value.value),
    usage: attempt.usage,
    model: candidate.name,
  };
}

// Streams the reply of the first model that succeeds. `complete` runs inside each model's attempt,
// so an error it throws moves on to the next model, as the post-processing always did.
export function streamFirstLeadReply<S extends z.ZodType<{ leadReplyText: string }>, T>(
  schema: S,
  sessionId: string,
  options: ReplyOptions,
  request: { system: string; prompt: string },
  complete: (reply: z.output<S> & { usage: AiAttemptUsage; model: string }) => T,
): Promise<T> {
  return firstModelThatSucceeds(options.abortSignal, async (candidate) => {
    const reply = await streamLeadText(candidate, schema, {
      actor: options.actor,
      sessionId,
      preadmitted: await options.admitReply(candidate.name),
      abortSignal: options.abortSignal,
      system: request.system,
      prompt: request.prompt,
      temperature: options.temperature,
      onPartial: options.onPartial,
    });
    return complete(reply);
  });
}

type StructuredRequest<S extends z.ZodType> = { schema: S; system: string; prompt: string; sessionId: string };

export async function classifyMessage<S extends z.ZodType>(
  request: StructuredRequest<S>,
  options: ClassifyOptions,
): Promise<{ intents: z.output<S>; usage: AiAttemptUsage; model: string }> {
  return firstModelThatSucceeds(
    options.abortSignal,
    async (candidate, index) =>
      classifyWith(candidate, request, {
        ...options,
        preadmitted: index === 0 ? options.preadmitted : await options.admitFallback?.(candidate.name),
      }),
    options.preadmitted?.model,
    options.models,
  );
}

// For optional extras: the next model is tried only while the short deadline, shared by all of them, lasts.
export async function classifyQuickly<S extends z.ZodType>(
  request: StructuredRequest<S> & { timeoutMs: number; temperature: number },
  options: { actor?: CurrentActor; admit: Admit; models?: ClassifyOptions["models"] },
): Promise<z.output<S>> {
  const deadline = AbortSignal.timeout(request.timeoutMs);
  const { intents } = await firstModelThatSucceeds(deadline, async (candidate) =>
    classifyWith(candidate, { ...request, deadline }, { actor: options.actor, preadmitted: await options.admit(candidate.name) }), undefined, options.models);
  return intents;
}

async function classifyWith<S extends z.ZodType>(
  candidate: Candidate,
  request: StructuredRequest<S> & { deadline?: AbortSignal; temperature?: number },
  options: Pick<ClassifyOptions, "actor" | "preadmitted" | "abortSignal">,
): Promise<{ intents: z.output<S>; usage: AiAttemptUsage; model: string }> {
  const attempt = await runGuardedAiAttempt(
    {
      actor: options.actor,
      model: candidate.name,
      activity: "simulation",
      sessionId: request.sessionId,
      abortSignal: options.abortSignal,
      preadmitted: options.preadmitted,
    },
    async (signal) => {
      // The deadline belongs to the provider call, not to the attempt: an interrupted attempt would lock the user's AI.
      const abortSignal = request.deadline ? AbortSignal.any([signal, request.deadline]) : signal;
      const result = await generateText({
        model: candidate.model,
        output: Output.object({ schema: request.schema }),
        system: request.system,
        prompt: request.prompt,
        maxOutputTokens: getAiMaxOutputTokens(),
        temperature: request.temperature ?? 0,
        maxRetries: 0,
        abortSignal,
      });
      return { value: result.output, usage: result.usage };
    },
  );
  return {
    intents: request.schema.parse(attempt.value),
    usage: attempt.usage,
    model: candidate.name,
  };
}
