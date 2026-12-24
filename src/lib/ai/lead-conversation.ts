import "server-only";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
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
  admitFallback: Admit;
  abortSignal?: AbortSignal;
};
export type ReplyOptions = {
  actor?: CurrentActor;
  personaContext: SimulationPersonaContext;
  revealedFactIds: string[];
  admitReply: Admit;
  abortSignal?: AbortSignal;
  onPartial?: LeadTextRequest["onPartial"];
};

// Lead conversations have no deterministic fallback: provider errors move to the next model and exhaustion rejects.
export async function firstModelThatSucceeds<T>(
  signal: AbortSignal | undefined,
  attempt: (candidate: Candidate, index: number) => Promise<T>,
) {
  for (const [index, candidate] of getLiveAiModels().entries()) {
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

type LeadTextRequest = {
  actor?: CurrentActor;
  sessionId?: string;
  preadmitted?: AiTurnAdmission;
  abortSignal?: AbortSignal;
  system: string;
  prompt: string;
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
      onPartial: options.onPartial,
    });
    return complete(reply);
  });
}

export async function classifyMessage<S extends z.ZodType>(
  request: { schema: S; system: string; prompt: string; sessionId: string },
  options: ClassifyOptions,
): Promise<{ intents: z.output<S>; usage: AiAttemptUsage; model: string }> {
  return firstModelThatSucceeds(
    options.abortSignal,
    async (candidate, index) => {
      const preadmitted =
        index === 0
          ? options.preadmitted
          : await options.admitFallback(candidate.name);
      const attempt = await runGuardedAiAttempt(
        {
          actor: options.actor,
          model: candidate.name,
          activity: "simulation",
          sessionId: request.sessionId,
          abortSignal: options.abortSignal,
          preadmitted,
        },
        async (signal) => {
          const result = await generateText({
            model: candidate.model,
            output: Output.object({ schema: request.schema }),
            system: request.system,
            prompt: request.prompt,
            maxOutputTokens: getAiMaxOutputTokens(),
            temperature: 0,
            maxRetries: 0,
            abortSignal: signal,
          });
          return { value: result.output, usage: result.usage };
        },
      );
      return {
        intents: request.schema.parse(attempt.value),
        usage: attempt.usage,
        model: candidate.name,
      };
    },
  );
}
