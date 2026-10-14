import { groq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { simulateStreamingMiddleware, wrapLanguageModel } from "ai";

const defaultNvidiaModel = "nvidia/nemotron-3-ultra-550b-a55b";
const defaultGroqModel = "openai/gpt-oss-20b";
const defaultOpenRouterModel = "nvidia/nemotron-3-super-120b-a12b:free";
const defaultMaxOutputTokens = 900;
const knownUnsupportedGroqStructuredOutputModels = new Set([
  "llama-3.3-70b-versatile",
]);

export function getLiveAiModels() {
  const candidates = [];

  if (process.env.NVIDIA_API_KEY) {
    const modelName = getConfiguredNvidiaModelName();
    const nvidia = createOpenAICompatible({
      name: "nvidia",
      apiKey: process.env.NVIDIA_API_KEY,
      baseURL: "https://integrate.api.nvidia.com/v1",
      supportsStructuredOutputs: true,
      includeUsage: true,
      transformRequestBody: (body) => ({
        ...body,
        // Keep the output budget available for the simulator's structured response.
        chat_template_kwargs: { enable_thinking: false },
      }),
    });

    candidates.push({
      name: `nvidia/${modelName}`,
      model: nvidia(modelName),
    });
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
      model: openrouter(modelName, { reasoning: { enabled: false, effort: "none" } }),
    });
  }

  if (process.env.GROQ_API_KEY) {
    const modelName = getConfiguredGroqModelName();

    if (!isKnownUnsupportedGroqStructuredOutputModel(modelName)) {
      candidates.push({
        name: `groq/${modelName}`,
        // Groq supports json_schema only without streaming.
        model: wrapLanguageModel({
          model: groq(modelName),
          middleware: simulateStreamingMiddleware(),
        }),
      });
    }
  }

  return candidates;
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

export function getConfiguredNvidiaModelName(env: Record<string, string | undefined> = process.env) {
  return env.NVIDIA_MODEL ?? defaultNvidiaModel;
}

export function isKnownUnsupportedGroqStructuredOutputModel(modelName: string) {
  return knownUnsupportedGroqStructuredOutputModels.has(modelName);
}
