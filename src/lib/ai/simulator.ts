import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { levelOneDecision } from "@/helpers/game/level-one-decision";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { hasLiveAiCredentials } from "@/lib/ai/model";
import { generateLevelOneReply } from "@/lib/ai/level-one";
import type { CurrentActor } from "@/types/auth";
import type { SimulationPersonaContext, AiTurnAdmission } from "@/types/simulation";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

type SimulationStreamOptions = {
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
  // The other levels are answered by their own turns; here they only bring a prompt injection, whose reply is written.
  if (input.levelId === 1 && !deterministic.promptInjectionDetected && !levelOneDecision(input.turnKind)) {
    return simulateLevelOneResponse(input, options);
  }
  return deterministicFallback(deterministic);
}

function assertOpenAiPhase(input: SimulationInput) {
  if (input.phase === "briefing" || input.phase === "warmup") {
    throw new Error("Esta fase utiliza atividades guiadas, sem IA aberta.");
  }
}

function defaultPersonaContext(input: SimulationInput) {
  return buildSimulationPersonaContext({
    seed: input.sessionId,
    levelId: input.levelId,
    phase: input.phase,
    lead: buildLeadIdentity({ seed: input.sessionId, levelId: input.levelId }),
  });
}

// Level 1 has no deterministic fallback: without live AI or after every model fails, the turn rejects.
async function simulateLevelOneResponse(
  input: SimulationInput,
  options: SimulationStreamOptions
): Promise<SimulationEvaluation> {
  if (!shouldUseLiveAi() || !options.admitReply) throw new Error("This level requires live AI");
  const reply = await generateLevelOneReply(input, {
    actor: options.actor, personaContext: options.personaContext ?? defaultPersonaContext(input), revealedFactIds: options.revealedFactIds ?? [], admitReply: options.admitReply,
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

function throwIfAborted(abortSignal: AbortSignal | undefined) {
  if (!abortSignal?.aborted) return;
  throw abortSignal.reason ?? new DOMException("Simulation request was aborted.", "AbortError");
}

function shouldUseLiveAi() {
  return process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials();
}

function deterministicFallback(evaluation: SimulationEvaluation): SimulationEvaluation {
  return { ...evaluation, modelUsed: "deterministic-fallback", ttfbMs: null };
}
