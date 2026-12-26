import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { normalizeSimulationFeedback } from "@/helpers/ai/simulation-feedback";
import { levelOneDecision } from "@/helpers/game/level-one-decision";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { getLiveAiModels, hasLiveAiCredentials } from "@/lib/ai/model";
import { startingWith } from "@/lib/ai/model-routing";
import { generateLevelOneReply } from "@/lib/ai/level-one";
import { generateSimulationAttempt } from "@/lib/ai/simulation-attempt";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { CurrentActor } from "@/types/auth";
import type { SimulationPersonaContext, AiTurnAdmission } from "@/types/simulation";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

type SimulationStreamOptions = {
  preadmitted?: AiTurnAdmission;
  admitFallback?: (model: string) => Promise<AiTurnAdmission>;
  admitReply?: (model: string) => Promise<AiTurnAdmission>;
  // Facts revealed up to and including this turn; the Level 1 reply may only state these.
  revealedFactIds?: string[];
  deterministicEvaluation?: SimulationEvaluation;
  actor?: CurrentActor;
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
  personaContext?: SimulationPersonaContext;
  abortSignal?: AbortSignal;
};

export async function simulateLeadResponse(
  input: SimulationInput,
  options: SimulationStreamOptions = {}
): Promise<SimulationEvaluation> {
  throwIfAborted(options.abortSignal);
  assertOpenAiPhase(input);
  const deterministic = options.deterministicEvaluation ?? evaluateSdrInput(input);
  const personaContext = options.personaContext ?? defaultPersonaContext(input);
  // Level two is answered by simulateLevelTwoTurn; here it only reaches the deterministic path for a prompt injection.
  if (input.levelId === 1 && !deterministic.promptInjectionDetected && !levelOneDecision(input.turnKind)) {
    return simulateLevelOneResponse(input, deterministic, personaContext, options);
  }
  if (usesDeterministicEngine(input, deterministic)) {
    return deterministicFallback(deterministic);
  }
  return simulateWithLiveModels(input, deterministic, personaContext, options);
}

function assertOpenAiPhase(input: SimulationInput) {
  if (input.phase === "briefing" || input.phase === "warmup") {
    throw new Error("Esta fase utiliza atividades guiadas, sem IA aberta.");
  }
}

function usesDeterministicEngine(input: SimulationInput, deterministic: SimulationEvaluation) {
  return deterministic.promptInjectionDetected || input.levelId === 0 || levelOneDecision(input.turnKind) !== null || !shouldUseLiveAi();
}

function defaultPersonaContext(input: SimulationInput) {
  return buildSimulationPersonaContext({
    seed: input.sessionId,
    levelId: input.levelId,
    phase: input.phase,
    lead: buildLeadIdentity({ seed: input.sessionId, levelId: input.levelId }),
  });
}

async function simulateWithLiveModels(
  input: SimulationInput,
  deterministic: SimulationEvaluation,
  personaContext: SimulationPersonaContext,
  options: SimulationStreamOptions
): Promise<SimulationEvaluation> {
  const failedModels: string[] = [];
  for (const [index, candidate] of startingWith(getLiveAiModels(), options.preadmitted?.model).entries()) {
    try {
      const preadmitted = index === 0 ? options.preadmitted : await options.admitFallback?.(candidate.name);
      const { output, usage } = await generateSimulationAttempt(candidate, { input, deterministic, personaContext, options: { ...options, preadmitted } });

      return {
        ...deterministic,
        modelUsed: candidate.name,
        ...(failedModels.length ? { aiFallbackReason: "live-ai-provider-or-schema-error" as const, aiFailureModels: failedModels } : {}),
        leadReplyText: output.leadReplyText,
        feedback: normalizeSimulationFeedback(output.feedback),
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.promptTokens + usage.completionTokens,
        estimatedCostUsd: usage.estimatedCostUsd ?? undefined,
        ttfbMs: usage.ttfbMs,
        modelLatencyMs: usage.durationMs,
        usageAccounted: true,
      };
    } catch (error) {
      recordProviderFailure(error, options.abortSignal, failedModels, candidate.name);
    }
  }

  return deterministicFallback(deterministic, {
    aiFallbackReason: "live-ai-provider-or-schema-error",
    aiFailureModels: failedModels,
  });
}

// Level 1 has no deterministic fallback: without live AI or after every model fails, the turn rejects.
async function simulateLevelOneResponse(
  input: SimulationInput,
  deterministic: SimulationEvaluation,
  personaContext: SimulationPersonaContext,
  options: SimulationStreamOptions
): Promise<SimulationEvaluation> {
  if (!shouldUseLiveAi() || !options.admitReply) throw new Error("This level requires live AI");
  const reply = await generateLevelOneReply(input, {
    actor: options.actor, personaContext, revealedFactIds: options.revealedFactIds ?? [], admitReply: options.admitReply,
    abortSignal: options.abortSignal, onPartial: options.onPartial,
  });
  const disclosedFactIds = reply.disclosedFactIds;
  const disclosed = new Set(disclosedFactIds);
  const disclosures = reply.disclosures.filter((disclosure) => disclosed.has(disclosure.factId))
    .map((disclosure) => ({ factId: disclosure.factId, quote: disclosure.quote.trim() }));
  const finalEvaluation = evaluateSdrInput({ ...input, disclosedFactIds }, { feedbackOnlyFactIds: reply.feedbackOnlyFactIds });
  return {
    ...finalEvaluation,
    intents: input.intents,
    disclosedFactIds,
    disclosures,
    modelUsed: reply.model,
    leadReplyText: reply.leadReplyText,
    promptTokens: reply.usage.promptTokens,
    completionTokens: reply.usage.completionTokens,
    totalTokens: reply.usage.promptTokens + reply.usage.completionTokens,
    estimatedCostUsd: reply.usage.estimatedCostUsd ?? undefined,
    ttfbMs: reply.usage.ttfbMs,
    modelLatencyMs: reply.usage.durationMs,
    usageAccounted: true,
  };
}

function recordProviderFailure(error: unknown, signal: AbortSignal | undefined, failures: string[], model: string) {
  if (error instanceof AiUsageError || signal?.aborted) throw error;
  failures.push(model);
  logAiSimulationFailure(model, error);
}

function throwIfAborted(abortSignal: AbortSignal | undefined) {
  if (!abortSignal?.aborted) return;
  throw abortSignal.reason ?? new DOMException("Simulation request was aborted.", "AbortError");
}

function shouldUseLiveAi() {
  return process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials();
}


function deterministicFallback(
  evaluation: SimulationEvaluation,
  fallback?: Pick<SimulationEvaluation, "aiFallbackReason" | "aiFailureModels">
): SimulationEvaluation {
  return {
    ...evaluation,
    ...fallback,
    modelUsed: "deterministic-fallback",
    ttfbMs: null,
  };
}

function logAiSimulationFailure(model: string, error: unknown) {
  console.error("AI simulation failed; trying deterministic fallback.", {
    model,
    errorName: error instanceof Error ? error.name : typeof error,
    messageLength: error instanceof Error ? error.message.length : undefined,
  });
}
