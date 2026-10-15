import "server-only";
import { generateText, Output } from "ai";
import {
  TENANT_CONFIG_AI_ERROR, TENANT_CONFIG_AI_MAX_OUTPUT_TOKENS, TENANT_CONFIG_AI_TIMEOUT_MS, TENANT_CONFIG_REVIEW_MESSAGE,
} from "@/constants/tenant-config";
import { buildTenantConfigConversationInstructions } from "@/helpers/ai/onboarding-prompt";
import { toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { AiUsageError } from "@/lib/ai/usage-error";
import type { CurrentActor } from "@/types/auth";
import { getLiveAiModels } from "@/lib/ai/model";
import { tenantConfigExtractionSchema } from "@/lib/validation/onboarding";
import type { TenantConfigAiUsage, TenantConfigDraft, TenantConfigMessage, TenantConfigTurnResult } from "@/types/tenant-config";

type GenerationResult = TenantConfigTurnResult & { usage: TenantConfigAiUsage[] };

export async function generateTenantConfigTurn(input: {
  baseline: TenantConfigDraft; baselineDeferredFields?: Array<keyof TenantConfigDraft>; messages: TenantConfigMessage[];
}, actor?: CurrentActor): Promise<GenerationResult> {
  const usage: TenantConfigAiUsage[] = [];
  if (process.env.AI_LIVE_MODE !== "true") return { ok: false, error: TENANT_CONFIG_AI_ERROR, usage };
  for (const candidate of getLiveAiModels()) {
    try {
      const attempt = await runGuardedAiAttempt({ actor, model: candidate.name, activity: "tenant-configuration" }, async (signal) => {
        const result = await generateText({
          model: candidate.model,
          output: Output.object({ schema: tenantConfigExtractionSchema }),
          system: buildTenantConfigConversationInstructions(),
          prompt: JSON.stringify(input),
          maxOutputTokens: TENANT_CONFIG_AI_MAX_OUTPUT_TOKENS,
          temperature: 0,
          maxRetries: 0,
          abortSignal: AbortSignal.any([signal, AbortSignal.timeout(TENANT_CONFIG_AI_TIMEOUT_MS)]),
        });
        return { value: result.output, usage: result.usage };
      });
      usage.push(attempt.usage);
      const { draft, deferredFields, reply } = tenantConfigExtractionSchema.parse(attempt.value);
      return { ok: true, draft, deferredFields, reply: toSavableTenantConfig(draft) ? TENANT_CONFIG_REVIEW_MESSAGE : reply, usage };
    } catch (error) {
      if (error instanceof AiUsageError) throw error;
    }
  }
  return { ok: false, error: TENANT_CONFIG_AI_ERROR, usage };
}
