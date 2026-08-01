import { generateText, Output } from "ai";
import { getAiMaxOutputTokens, getLiveAiModels, hasLiveAiCredentials } from "@/lib/ai/model";
import {
  tenantConfigPayloadSchema,
  type TenantConfigPayload,
} from "@/lib/validation/tenant-config";

const onboardingSchema = tenantConfigPayloadSchema;

export type OnboardingExtraction = TenantConfigPayload;

export async function extractTenantConfigFromText(
  description: string
): Promise<OnboardingExtraction> {
  if (process.env.AI_LIVE_MODE === "true" && hasLiveAiCredentials()) {
    for (const candidate of getLiveAiModels()) {
      try {
        const { output } = await generateText({
          model: candidate.model,
          maxOutputTokens: getAiMaxOutputTokens(),
          output: Output.object({ schema: onboardingSchema }),
          prompt: [
            "Extraia configuração comercial de um tenant B2B para um simulador de SDR.",
            "Responda em JSON estruturado.",
            description,
          ].join("\n\n"),
        });

        return output;
      } catch (error) {
        console.error(`AI onboarding extraction failed with ${candidate.name}; trying fallback.`, error);
      }
    }
  }

  return heuristicExtraction(description);
}

function heuristicExtraction(description: string): OnboardingExtraction {
  const lower = description.toLowerCase();
  const averageTicketMatch = lower.match(/(?:ticket|contrato|mrr|valor).*?(\d+[.,]?\d*)/);
  const averageTicket = averageTicketMatch
    ? Number(averageTicketMatch[1].replace(",", "."))
    : 25000;

  return {
    salesFramework: lower.includes("spin") ? "SPIN Selling" : "BANT consultivo",
    idealCustomerProfile:
      "Empresas B2B com operação comercial estruturada e necessidade de qualificar leads com mais consistência.",
    productPainPoints: [
      "Rampagem lenta",
      "Baixa padronização de abordagem",
      "Pouca visibilidade sobre gaps de SDRs",
    ],
    commonObjections: [
      "Não temos budget",
      "Já temos treinamento interno",
      "Não está na prioridade do trimestre",
    ],
    averageTicket,
    market: lower.includes("saas") ? "SaaS B2B" : "Vendas consultivas B2B",
    decisionCriteria: ["ROI", "aderência ao playbook", "segurança", "tempo de implantação"],
  };
}
