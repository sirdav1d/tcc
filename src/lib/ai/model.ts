import { groq } from "@ai-sdk/groq";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

export const defaultGroqModel = "openai/gpt-oss-20b";
const defaultOpenRouterModel = "openai/gpt-oss-20b:free";
const defaultMaxOutputTokens = 900;
const knownUnsupportedGroqStructuredOutputModels = new Set([
  "llama-3.3-70b-versatile",
]);

export function getLiveAiModels() {
  const candidates = [];

  if (process.env.GROQ_API_KEY) {
    const modelName = getConfiguredGroqModelName();

    if (!isKnownUnsupportedGroqStructuredOutputModel(modelName)) {
      candidates.push({
        name: `groq/${modelName}`,
        model: groq(modelName),
      });
    }
  }

  if (process.env.OPENROUTER_API_KEY) {
    const modelName = process.env.OPENROUTER_MODEL ?? defaultOpenRouterModel;
    const openrouter = createOpenRouter({
      apiKey: process.env.OPENROUTER_API_KEY,
      appName: "Serious Game SDR",
      appUrl: process.env.NEXT_PUBLIC_APP_URL,
    });

    candidates.push({
      name: `openrouter/${modelName}`,
      model: openrouter(modelName),
    });
  }

  return candidates;
}

export function getPrimaryAiModel() {
  const [primary] = getLiveAiModels();

  if (!primary) {
    throw new Error("Nenhuma credencial de IA live configurada.");
  }

  return primary.model;
}

export function getPrimaryAiModelName() {
  return getLiveAiModels()[0]?.name ?? "deterministic-fallback";
}

export function getAiMaxOutputTokens() {
  const value = Number(process.env.AI_MAX_OUTPUT_TOKENS ?? defaultMaxOutputTokens);
  return Number.isFinite(value) && value > 0 ? value : defaultMaxOutputTokens;
}

export function hasLiveAiCredentials() {
  return getLiveAiModels().length > 0;
}

export function getConfiguredGroqModelName(env: Record<string, string | undefined> = process.env) {
  return env.GROQ_MODEL ?? defaultGroqModel;
}

export function isKnownUnsupportedGroqStructuredOutputModel(modelName: string) {
  return knownUnsupportedGroqStructuredOutputModels.has(modelName);
}
