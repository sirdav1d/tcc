import "server-only";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { LEAD_CASE_DEADLINE_MS, SALE_REPLY_DEADLINE_MS } from "@/constants/ai";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
import { leadVoices, startingWith } from "@/lib/ai/model-routing";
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
  // The words of the message say what it asks when no AI reads it in time.
  inSale?: boolean;
  // Another limit for the whole line of models.
  deadlineMs?: number;
};
export type ReplyOptions = {
  actor?: CurrentActor;
  personaContext: SimulationPersonaContext;
  revealedFactIds: string[];
  admitReply: Admit;
  abortSignal?: AbortSignal;
  temperature?: number;
  onPartial?: LeadTextRequest["onPartial"];
  // A sale has written lines, so its lead is spoken only by the good models and within a deadline.
  inSale?: boolean;
  // The model whose call the turn has already reserved, when the reply is the first one.
  reservedModel?: string;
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
  deadline?: AbortSignal;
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
        signal: withDeadline(signal, request.deadline),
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

// The deadline belongs to the provider call, not to the attempt: an interrupted attempt would lock the user's AI.
const withDeadline = (signal: AbortSignal, deadline?: AbortSignal) =>
  deadline ? AbortSignal.any([signal, deadline]) : signal;

// Thrown by `complete` for a line the lead has already said. The next model may say something new; when none does, the first one stays,
// because an old line is better than an answer to something nobody asked.
export class RepeatedReply extends Error {
  constructor(readonly reply: unknown) { super("Lead reply was already said"); }
}

// Streams the reply of the first model that succeeds. `complete` runs inside each model's attempt,
// so an error it throws moves on to the next model, as the post-processing always did.
export async function streamFirstLeadReply<S extends z.ZodType<{ leadReplyText: string }>, T>(
  schema: S,
  sessionId: string,
  options: ReplyOptions,
  request: { system: string; prompt: string },
  complete: (reply: z.output<S> & { usage: AiAttemptUsage; model: string }) => T,
): Promise<T> {
  const { abortSignal, inSale } = options;
  const deadline = inSale ? AbortSignal.timeout(SALE_REPLY_DEADLINE_MS) : undefined;
  const giveUp = abortSignal ? withDeadline(abortSignal, deadline) : deadline;
  let repeated: RepeatedReply | undefined;
  const attempt = async (candidate: Candidate) => {
    const reply = await streamLeadText(candidate, schema, {
      actor: options.actor,
      sessionId,
      preadmitted: await options.admitReply(candidate.name),
      abortSignal,
      deadline,
      system: request.system,
      prompt: request.prompt,
      temperature: options.temperature,
      onPartial: options.onPartial,
    });
    try {
      return complete(reply);
    } catch (error) {
      if (error instanceof RepeatedReply) repeated ??= error;
      throw error;
    }
  };
  try {
    return await firstModelThatSucceeds(giveUp, attempt, inSale ? options.reservedModel : undefined, inSale ? leadVoices(getLiveAiModels()) : undefined);
  } catch (error) {
    if (!repeated || error instanceof AiUsageError || abortSignal?.aborted) throw error;
    return repeated.reply as T;
  }
}

type StructuredRequest<S extends z.ZodType> = { schema: S; system: string; prompt: string; sessionId: string };

export async function classifyMessage<S extends z.ZodType>(
  request: StructuredRequest<S>,
  options: ClassifyOptions,
): Promise<{ intents: z.output<S>; usage: AiAttemptUsage; model: string }> {
  const { abortSignal, inSale, deadlineMs = inSale ? SALE_REPLY_DEADLINE_MS : undefined } = options;
  const deadline = deadlineMs ? AbortSignal.timeout(deadlineMs) : undefined;
  return firstModelThatSucceeds(
    abortSignal ? withDeadline(abortSignal, deadline) : deadline,
    async (candidate, index) =>
      classifyWith(candidate, { ...request, deadline }, {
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
      const abortSignal = withDeadline(signal, request.deadline);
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
