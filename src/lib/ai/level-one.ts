import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { buildLevelOneIntentPrompt, buildLevelOneReplyPrompt } from "@/helpers/ai/level-one-prompts";
import { revealedIcpFacts } from "@/helpers/game/icp-evidence";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
import { streamStructuredOutput } from "@/lib/ai/stream-structured-output";
import { AiUsageError } from "@/lib/ai/usage-error";
import { levelOneIntentsSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { SimulationInput } from "@/types/domain";
import type { LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";
import type { AiTurnAdmission, SimulationPersonaContext } from "@/types/simulation";

const replySchema = z.object({ leadReplyText: z.string().trim().min(1).max(4_000) }).strict();
type Candidate = ReturnType<typeof getLiveAiModels>[number];
type Admit = (model: string) => Promise<AiTurnAdmission>;
type ClassifyOptions = { actor?: CurrentActor; preadmitted?: AiTurnAdmission; admitFallback: Admit; abortSignal?: AbortSignal };
type ReplyOptions = {
  actor?: CurrentActor; personaContext: SimulationPersonaContext; revealedFactIds: string[]; admitReply: Admit; abortSignal?: AbortSignal;
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
};

// Level 1 has no deterministic fallback: provider errors move to the next model and exhaustion rejects.
async function firstModelThatSucceeds<T>(signal: AbortSignal | undefined, attempt: (candidate: Candidate, index: number) => Promise<T>) {
  for (const [index, candidate] of getLiveAiModels().entries()) {
    try {
      return await attempt(candidate, index);
    } catch (error) {
      if (error instanceof AiUsageError || signal?.aborted) throw error;
      console.error("Level one AI call failed.", { model: candidate.name, errorName: error instanceof Error ? error.name : typeof error });
    }
  }
  throw new Error("Level one AI unavailable");
}

function scenarioIcp(input: SimulationInput) {
  const icp = input.scenario?.icp;
  if (!icp) throw new Error("Level one scenario lacks ICP facts");
  return icp;
}

export async function classifyLevelOneIntents(input: SimulationInput, options: ClassifyOptions): Promise<{ intents: LevelOneIntents; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildLevelOneIntentPrompt({
    criteria: scenarioIcp(input).criteria, message: input.message, history: input.confirmedHistory ?? [],
  });
  return firstModelThatSucceeds(options.abortSignal, async (candidate, index) => {
    const preadmitted = index === 0 ? options.preadmitted : await options.admitFallback(candidate.name);
    const attempt = await runGuardedAiAttempt({ actor: options.actor, model: candidate.name, activity: "simulation",
      sessionId: input.sessionId, abortSignal: options.abortSignal, preadmitted }, async (signal) => {
      const result = await generateText({ model: candidate.model, output: Output.object({ schema: levelOneIntentsSchema }),
        system, prompt, maxOutputTokens: getAiMaxOutputTokens(), temperature: 0, maxRetries: 0, abortSignal: signal });
      return { value: result.output, usage: result.usage };
    });
    return { intents: levelOneIntentsSchema.parse(attempt.value), usage: attempt.usage, model: candidate.name };
  });
}

export async function generateLevelOneReply(input: SimulationInput, options: ReplyOptions): Promise<{ leadReplyText: string; usage: AiAttemptUsage; model: string; ttfbMs: number | null }> {
  const scenario = input.scenario as PedagogyScenario;
  const { system, prompt } = buildLevelOneReplyPrompt({
    persona: options.personaContext, company: scenario.identity.company.name,
    facts: revealedIcpFacts({ ...scenario, icp: scenarioIcp(input) }, options.revealedFactIds),
    history: input.confirmedHistory ?? [], message: input.message, firstTurn: !input.confirmedHistory?.length,
  });
  return firstModelThatSucceeds(options.abortSignal, async (candidate) => {
    const preadmitted = await options.admitReply(candidate.name);
    const attempt = await runGuardedAiAttempt({ actor: options.actor, model: candidate.name, activity: "simulation",
      sessionId: input.sessionId, abortSignal: options.abortSignal, preadmitted }, async (signal) => streamStructuredOutput({ candidate, system, prompt, schema: replySchema, signal, onPartial: options.onPartial }));
    // The failure is raised only after the attempt was settled with the usage the provider reported.
    if ("error" in attempt.value) throw attempt.value.error;
    return { leadReplyText: replySchema.parse(attempt.value.value).leadReplyText, usage: attempt.usage, model: candidate.name, ttfbMs: attempt.usage.ttfbMs };
  });
}
