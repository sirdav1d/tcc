import "server-only";
import { generateText, Output } from "ai";
import { LEVEL_ZERO_AI_ERROR, LEVEL_ZERO_AI_MAX_OUTPUT_TOKENS, LEVEL_ZERO_AI_PROVIDER_TIMEOUT_MS, LEVEL_ZERO_CONTEXT_ERROR } from "@/constants/level-zero-ai";
import { buildLevelZeroExampleInstructions } from "@/helpers/ai/level-zero-prompt";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { CurrentActor } from "@/types/auth";
import { getLiveAiModels } from "@/lib/ai/model";
import { levelZeroCommercialContextSchema, levelZeroExampleSchema } from "@/lib/validation/level-zero-examples";
import type { TenantConfig } from "@/types/domain";
import type { LevelZeroAiUsage, LevelZeroGenerationResult } from "@/types/level-zero";

export async function generateLevelZeroExamples(config: TenantConfig, actor?: CurrentActor): Promise<LevelZeroGenerationResult> {
  const usage: LevelZeroAiUsage[] = [];
  const context = levelZeroCommercialContextSchema.safeParse(config);
  if (!context.success) return { ok: false, code: "missing-context", error: LEVEL_ZERO_CONTEXT_ERROR, usage };
  if (process.env.AI_LIVE_MODE !== "true") return unavailable(usage);

  for (const candidate of getLiveAiModels()) {
    try {
      const attempt = await runGuardedAiAttempt({ actor, model: candidate.name, activity: "level-zero-examples" }, async (signal) => {
        const result = await generateText({
          model: candidate.model,
          output: Output.object({ schema: levelZeroExampleSchema }),
          system: buildLevelZeroExampleInstructions(),
          prompt: JSON.stringify(context.data),
          maxOutputTokens: LEVEL_ZERO_AI_MAX_OUTPUT_TOKENS,
          temperature: 0,
          maxRetries: 0,
          abortSignal: AbortSignal.any([signal, AbortSignal.timeout(LEVEL_ZERO_AI_PROVIDER_TIMEOUT_MS)]),
        });
        return { value: result.output, usage: result.usage };
      });
      usage.push(attempt.usage);
      const example = levelZeroExampleSchema.parse(attempt.value);
      if (example.contactRole.toLowerCase() === example.approverRole.toLowerCase()) throw new Error("Distinct decision roles required");
      return { ok: true, example, usage };
    } catch (error) {
      // Provider errors can contain prompts or credentials. Never forward them to the client.
      if (error instanceof AiUsageError) throw error;
    }
  }
  return unavailable(usage);
}

function unavailable(usage: LevelZeroAiUsage[]): LevelZeroGenerationResult {
  return { ok: false, code: "unavailable", error: LEVEL_ZERO_AI_ERROR, usage };
}
