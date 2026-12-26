import "server-only";
import { generateText, Output } from "ai";
import { LEVEL_TWO_MATERIAL_AI_ACTIVITY, LEVEL_TWO_MATERIAL_MAX_OUTPUT_TOKENS, LEVEL_TWO_MATERIAL_PROVIDER_TIMEOUT_MS } from "@/constants/level-two-material";
import { buildLevelTwoMaterialInstructions } from "@/helpers/ai/level-two-material-prompt";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getLiveAiModels } from "@/lib/ai/model";
import { AiUsageError } from "@/lib/ai/usage-error";
import { levelTwoMaterialContextSchema, levelTwoMaterialSchema } from "@/lib/validation/level-two-material";
import type { CurrentActor } from "@/types/auth";
import type { TenantConfig } from "@/types/domain";
import type { LevelTwoMaterialContent } from "@/types/level-two-material";

export type LevelTwoMaterialGeneration = { ok: true; content: LevelTwoMaterialContent } | { ok: false };

export async function generateLevelTwoMaterial(config: TenantConfig, actor?: CurrentActor): Promise<LevelTwoMaterialGeneration> {
  const context = levelTwoMaterialContextSchema.safeParse(config);
  if (!context.success) return { ok: false };
  if (process.env.AI_LIVE_MODE !== "true") return { ok: false };

  for (const candidate of getLiveAiModels()) {
    try {
      const attempt = await runGuardedAiAttempt({ actor, model: candidate.name, activity: LEVEL_TWO_MATERIAL_AI_ACTIVITY }, async (signal) => {
        const result = await generateText({
          model: candidate.model,
          output: Output.object({ schema: levelTwoMaterialSchema }),
          system: buildLevelTwoMaterialInstructions(),
          prompt: JSON.stringify(context.data),
          maxOutputTokens: LEVEL_TWO_MATERIAL_MAX_OUTPUT_TOKENS,
          temperature: 0,
          maxRetries: 0,
          abortSignal: AbortSignal.any([signal, AbortSignal.timeout(LEVEL_TWO_MATERIAL_PROVIDER_TIMEOUT_MS)]),
        });
        return { value: result.output, usage: result.usage };
      });
      return { ok: true, content: levelTwoMaterialSchema.parse(attempt.value) };
    } catch (error) {
      // Provider errors can contain prompts or credentials. Only the usage limit reaches the caller.
      if (error instanceof AiUsageError) throw error;
    }
  }
  return { ok: false };
}
