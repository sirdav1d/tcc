import { AI_GATEWAY_FREE_MODELS, CLOUDFLARE_JUDGE_MODEL, CLOUDFLARE_LEAD_MODEL } from "@/constants/ai";

type CostInput = {
  model: string;
  promptTokens?: number;
  completionTokens?: number;
};

export function estimateAiCostUsd(input: CostInput): number | null {
  const promptTokens = sanitizeTokenCount(input.promptTokens);
  const completionTokens = sanitizeTokenCount(input.completionTokens);
  const { inputUsdPerMillion, outputUsdPerMillion } = getTokenRates(input.model);

  if (
    promptTokens !== undefined &&
    completionTokens !== undefined &&
    inputUsdPerMillion !== undefined &&
    outputUsdPerMillion !== undefined
  ) {
    return roundUsd(
      (promptTokens / 1_000_000) * inputUsdPerMillion +
        (completionTokens / 1_000_000) * outputUsdPerMillion
    );
  }

  if (isFreeModel(input.model)) {
    return 0;
  }

  return null;
}

export function getAiCostEnvKeyPrefix(model: string) {
  return `AI_COST_${model.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").toUpperCase()}`;
}

function getTokenRates(model: string) {
  const prefix = getAiCostEnvKeyPrefix(model);

  return {
    inputUsdPerMillion: readPositiveNumber(`${prefix}_INPUT_USD_PER_1M`),
    outputUsdPerMillion: readPositiveNumber(`${prefix}_OUTPUT_USD_PER_1M`),
  };
}

function sanitizeTokenCount(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

function readPositiveNumber(key: string) {
  if (!process.env[key]?.trim()) return undefined;
  const value = Number(process.env[key]);

  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

const FREE_GATEWAY_MODELS = new Set([...AI_GATEWAY_FREE_MODELS.map((model) => `vercel/${model}`), `cloudflare/${CLOUDFLARE_LEAD_MODEL}`, `cloudflare/${CLOUDFLARE_JUDGE_MODEL}`]);

function isFreeModel(model: string) {
  return (model.startsWith("openrouter/") && model.endsWith(":free")) || FREE_GATEWAY_MODELS.has(model);
}

function roundUsd(value: number) {
  return Number(value.toFixed(6));
}
