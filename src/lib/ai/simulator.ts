import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import { getLiveAiModels, hasLiveAiCredentials } from "@/lib/ai/model";
import { generateSimulationAttempt } from "@/lib/ai/simulation-attempt";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { CurrentActor } from "@/lib/auth/current-user";
import type { SimulationPersonaContext } from "@/helpers/game/personas";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

type SimulationStreamOptions = {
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
  const deterministic = evaluateSdrInput(input);
  const failedModels: string[] = [];
  const personaContext =
    options.personaContext ??
    buildSimulationPersonaContext({
      tenantId: input.tenant.id,
      userId: input.user.id,
      sessionId: input.sessionId,
      levelId: input.levelId,
      phase: input.phase,
      journey: input.journey,
    });

  if (deterministic.promptInjectionDetected || input.levelId === 0 || !shouldUseLiveAi()) {
    return deterministicFallback(deterministic);
  }

  for (const candidate of getLiveAiModels()) {
    try {
      const { output, usage } = await generateSimulationAttempt(candidate, { input, deterministic, personaContext, options });

      return {
        ...deterministic,
        modelUsed: candidate.name,
        leadReplyText: output.leadReplyText,
        feedback: normalizeFeedback(output.feedback),
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.promptTokens + usage.completionTokens,
        estimatedCostUsd: usage.estimatedCostUsd ?? undefined,
        ttfbMs: usage.ttfbMs ?? undefined,
        usageAccounted: true,
      };
    } catch (error) {
      if (error instanceof AiUsageError) throw error;
      if (options.abortSignal?.aborted) throw error;
      failedModels.push(candidate.name);
      logAiSimulationFailure(candidate.name, error);
    }
  }

  return deterministicFallback(deterministic, {
    aiFallbackReason: "live-ai-provider-or-schema-error",
    aiFailureModels: failedModels,
  });
}

function throwIfAborted(abortSignal: AbortSignal | undefined) {
  if (!abortSignal?.aborted) return;
  throw abortSignal.reason ?? new DOMException("Simulation request was aborted.", "AbortError");
}

function shouldUseLiveAi() {
  return process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials();
}

function normalizeFeedback(value: string) {
  return value
    .replace(/\bprobe\b/gi, "investigue")
    .replace(/\s+/g, " ")
    .trim();
}

function deterministicFallback(
  evaluation: SimulationEvaluation,
  fallback?: Pick<SimulationEvaluation, "aiFallbackReason" | "aiFailureModels">
): SimulationEvaluation {
  return {
    ...evaluation,
    ...fallback,
    modelUsed: "deterministic-fallback",
  };
}

function logAiSimulationFailure(model: string, error: unknown) {
  console.error("AI simulation failed; trying deterministic fallback.", {
    model,
    errorName: error instanceof Error ? error.name : typeof error,
    messageLength: error instanceof Error ? error.message.length : undefined,
  });
}
