import { Output, streamText } from "ai";
import { z } from "zod";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import { buildSimulationPersonaContext } from "@/helpers/game/personas";
import { getAiMaxOutputTokens, getLiveAiModels, hasLiveAiCredentials } from "@/lib/ai/model";
import {
  buildSimulationSystemPrompt,
  buildSimulationUserPrompt,
} from "@/helpers/ai/prompts";
import { estimateAiCostUsd } from "@/helpers/ai/costs";
import type { SimulationPersonaContext } from "@/helpers/game/personas";
import type { SimulationEvaluation, SimulationInput } from "@/types/domain";

const aiSimulationSchema = z.object({
  leadReplyText: z.string().trim().min(1).max(4_000),
  feedback: z.string().trim().min(1).max(2_000),
});

type SimulationStreamOptions = {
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
      const result = streamText({
        model: candidate.model,
        abortSignal: options.abortSignal,
        maxOutputTokens: getAiMaxOutputTokens(),
        output: Output.object({ schema: aiSimulationSchema }),
        system: buildSimulationSystemPrompt({
          tenantConfig: input.tenantConfig,
          levelId: input.levelId,
          phase: input.phase,
          personaContext,
        }),
        prompt: buildSimulationUserPrompt({
          message: input.message,
          history: input.history,
          deterministicEvaluation: deterministic,
        }),
      });
      let lastPartialLeadReplyText = "";

      for await (const partial of result.partialOutputStream) {
        const leadReplyText = partial.leadReplyText;

        if (
          typeof leadReplyText === "string" &&
          leadReplyText.length > 0 &&
          leadReplyText !== lastPartialLeadReplyText
        ) {
          lastPartialLeadReplyText = leadReplyText;
          await options.onPartial?.({ leadReplyText });
        }
      }

      const output = await result.output;
      const usage = await result.totalUsage;
      const promptTokens = usage.inputTokens ?? undefined;
      const completionTokens = usage.outputTokens ?? undefined;
      const totalTokens = usage.totalTokens ?? undefined;

      return {
        ...deterministic,
        modelUsed: candidate.name,
        leadReplyText: output.leadReplyText,
        feedback: normalizeFeedback(output.feedback),
        promptTokens,
        completionTokens,
        totalTokens,
        estimatedCostUsd: estimateAiCostUsd({
          model: candidate.name,
          promptTokens,
          completionTokens,
        }),
      };
    } catch (error) {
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
