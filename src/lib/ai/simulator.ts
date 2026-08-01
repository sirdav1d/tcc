import { Output, streamText } from "ai";
import { z } from "zod";
import { calculateCurrentPatience, evaluateSdrInput } from "@/helpers/game/pedagogy";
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
  leadReplyText: z.string().min(1),
  patienceDelta: z.number().min(-50).max(40),
  techniqueIdentified: z.string().min(1),
  feedback: z.string().min(1),
  gameOver: z.boolean(),
  levelCompleted: z.boolean(),
});

type SimulationStreamOptions = {
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
  personaContext?: SimulationPersonaContext;
};

export async function simulateLeadResponse(
  input: SimulationInput,
  options: SimulationStreamOptions = {}
): Promise<SimulationEvaluation> {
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
        patienceDelta: output.patienceDelta,
        currentPatience: calculateCurrentPatience(input.currentPatience, output.patienceDelta),
        techniqueIdentified: normalizeTechnique(output.techniqueIdentified),
        feedback: normalizeFeedback(output.feedback),
        gameOver: output.gameOver,
        levelCompleted: output.levelCompleted,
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
      failedModels.push(candidate.name);
      logAiSimulationFailure(candidate.name, error);
    }
  }

  return deterministicFallback(deterministic, {
    aiFallbackReason: "live-ai-provider-or-schema-error",
    aiFailureModels: failedModels,
  });
}

function shouldUseLiveAi() {
  return process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials();
}

function normalizeTechnique(value: string): SimulationEvaluation["techniqueIdentified"] {
  const normalized = value.toLowerCase();

  if (normalized.includes("dor")) return "investigacao_de_dor";
  if (normalized.includes("objec")) return "acolhimento_de_objecao";
  if (normalized.includes("qual")) return "qualificacao_avancada";
  if (normalized.includes("fech")) return "fechamento";
  if (normalized.includes("prompt")) return "prompt_injection";
  if (normalized.includes("tri")) return "triagem";
  if (normalized.includes("super")) return "superficial";

  return "produto_antes_da_dor";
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
