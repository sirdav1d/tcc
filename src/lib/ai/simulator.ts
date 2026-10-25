import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { normalizeSimulationFeedback } from "@/helpers/ai/simulation-feedback";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { getLiveAiModels, hasLiveAiCredentials } from "@/lib/ai/model";
import { generateSimulationAttempt } from "@/lib/ai/simulation-attempt";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { CurrentActor } from "@/types/auth";
import type { SimulationPersonaContext, AiTurnAdmission } from "@/types/simulation";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

type SimulationStreamOptions = {
  preadmitted?: AiTurnAdmission;
  admitFallback?: (model: string) => Promise<AiTurnAdmission>;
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
  if (input.phase === "briefing" || input.phase === "warmup") {
    throw new Error("Esta fase utiliza atividades guiadas, sem IA aberta.");
  }
  const deterministic = options.deterministicEvaluation ?? evaluateSdrInput(input);
  const failedModels: string[] = [];
  const personaContext =
    options.personaContext ??
    buildSimulationPersonaContext({
      seed: input.sessionId,
      levelId: input.levelId,
      phase: input.phase,
      lead: buildLeadIdentity({ seed: input.sessionId, levelId: input.levelId }),
    });

  if (deterministic.promptInjectionDetected || input.levelId === 0 || !shouldUseLiveAi()) {
    return deterministicFallback(deterministic);
  }

  for (const [index, candidate] of getLiveAiModels().entries()) {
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
