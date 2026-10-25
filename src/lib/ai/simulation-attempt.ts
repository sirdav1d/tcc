import "server-only";
import { z } from "zod";
import { buildSimulationSystemPrompt, buildSimulationUserPrompt } from "@/helpers/ai/prompts";
import { authorizedNarratives } from "@/helpers/ai/simulation-narrative";
import type { SimulationPersonaContext, AiTurnAdmission } from "@/types/simulation";
import type { getLiveAiModels } from "@/lib/ai/model";
import { streamStructuredOutput } from "@/lib/ai/stream-structured-output";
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
    return streamStructuredOutput({ candidate, schema: outputSchema, signal,
      system: buildSimulationSystemPrompt({ tenantConfig: input.tenantConfig, levelId: input.levelId, phase: input.phase, personaContext }),
      prompt: buildSimulationUserPrompt({ message: input.message, deterministicEvaluation: deterministic, confirmedHistory: input.confirmedHistory, revealedSummary: input.revealedSummary }) });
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
