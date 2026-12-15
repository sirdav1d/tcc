import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { buildLevelOneIntentPrompt, buildLevelOneOpeningPrompt, buildLevelOneReplyPrompt } from "@/helpers/ai/level-one-prompts";
import { requestedIcpFactIds, revealedIcpFacts, validatedDisclosureFactIds } from "@/helpers/game/icp-evidence";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";
import { streamStructuredOutput } from "@/lib/ai/stream-structured-output";
import { AiUsageError } from "@/lib/ai/usage-error";
import { levelOneIntentsSchema } from "@/lib/validation/simulation";
import type { AiAttemptUsage } from "@/types/ai-usage";
import type { CurrentActor } from "@/types/auth";
import type { SimulationInput } from "@/types/domain";
import type { LevelOneDisclosure, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";
import type { AiTurnAdmission, SimulationPersonaContext } from "@/types/simulation";

const disclosureSchema = z.object({
  factId: z.string().trim().min(1).max(40), state: z.enum(["confirmed", "denied", "unclear"]),
  quote: z.string().trim().max(240).default(""),
}).strict();
const replySchema = z.object({ leadReplyText: z.string().trim().min(1).max(4_000), disclosures: z.array(disclosureSchema).max(5).default([]) }).strict();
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

type LeadTextRequest = { actor?: CurrentActor; sessionId?: string; preadmitted?: AiTurnAdmission; abortSignal?: AbortSignal; system: string; prompt: string; onPartial?: ReplyOptions["onPartial"] };

async function streamLeadText(candidate: Candidate, request: LeadTextRequest) {
  const attempt = await runGuardedAiAttempt({ actor: request.actor, model: candidate.name, activity: "simulation",
    sessionId: request.sessionId, abortSignal: request.abortSignal, preadmitted: request.preadmitted }, async (signal) => streamStructuredOutput({ candidate, system: request.system, prompt: request.prompt, schema: replySchema, signal, onPartial: request.onPartial }));
  // The failure is raised only after the attempt was settled with the usage the provider reported.
  if ("error" in attempt.value) throw attempt.value.error;
  return { ...replySchema.parse(attempt.value.value), usage: attempt.usage, model: candidate.name };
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

export async function generateLevelOneReply(input: SimulationInput, options: ReplyOptions): Promise<{ leadReplyText: string; disclosures: LevelOneDisclosure[]; disclosedFactIds: string[]; usage: AiAttemptUsage; model: string; ttfbMs: number | null }> {
  const scenario = input.scenario as PedagogyScenario;
  const scenarioWithIcp = { ...scenario, icp: scenarioIcp(input) };
  const { system, prompt } = buildLevelOneReplyPrompt({
    persona: options.personaContext, scenario: scenarioWithIcp,
    facts: revealedIcpFacts(scenarioWithIcp, options.revealedFactIds),
    history: input.confirmedHistory ?? [], message: input.message,
    requestedFactIds: requestedIcpFactIds(scenarioWithIcp.icp, input.intents?.asked ?? []),
  });
  return firstModelThatSucceeds(options.abortSignal, async (candidate) => {
    const result = await streamLeadText(candidate, { actor: options.actor, sessionId: input.sessionId, preadmitted: await options.admitReply(candidate.name),
      abortSignal: options.abortSignal, system, prompt, onPartial: options.onPartial });
    const disclosedFactIds = input.intents ? validatedDisclosureFactIds({ scenario: scenarioWithIcp, intents: input.intents,
      disclosures: result.disclosures, leadReplyText: result.leadReplyText }) : [];
    return { ...result, disclosedFactIds, ttfbMs: result.usage.ttfbMs };
  });
}

// No session id: the admission RPC only accepts legacy sessions, so the opening is limited by the user's quota and single active operation.
export async function generateLevelOneOpening(input: { scenario: PedagogyScenario; personaContext: SimulationPersonaContext }, options: { actor?: CurrentActor; onPartial?: ReplyOptions["onPartial"] }): Promise<{ leadReplyText: string; usage: AiAttemptUsage; model: string }> {
  const { system, prompt } = buildLevelOneOpeningPrompt({ persona: input.personaContext, scenario: input.scenario });
  return firstModelThatSucceeds(undefined, (candidate) => streamLeadText(candidate, { actor: options.actor, system, prompt, onPartial: options.onPartial }));
}
