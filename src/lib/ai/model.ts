import { createGroq, groq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { simulateStreamingMiddleware, wrapLanguageModel } from "ai";

import { DEFAULT_NVIDIA_MODEL, NVIDIA_API_BASE_URL, DEFAULT_GROQ_MODEL, DEFAULT_OPENROUTER_MODEL, DEFAULT_MAX_OUTPUT_TOKENS, UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS } from "@/constants/ai";

export function getLiveAiModels() {
  const localModel = getLocalProvider();
  if (localModel) return [localModel];
  const candidates = [];

  if (process.env.NVIDIA_API_KEY) {
    const modelName = process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL;
    const nvidia = createOpenAICompatible({
      name: "nvidia",
      apiKey: process.env.NVIDIA_API_KEY,
      baseURL: NVIDIA_API_BASE_URL,
      supportsStructuredOutputs: true,
      includeUsage: true,
      transformRequestBody: (body) => ({ ...body, chat_template_kwargs: { enable_thinking: false } }),
    });
    candidates.push({ name: `nvidia/${modelName.replace(/^nvidia\//, "")}`, model: nvidia(modelName) });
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

  if (process.env.OPENROUTER_API_KEY && isFreeOpenRouterModel(getConfiguredOpenRouterModelName())) {
    const modelName = getConfiguredOpenRouterModelName();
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

  return candidates;
}

export function getPrimaryAiModelName() {
  return getLiveAiModels()[0]?.name ?? "deterministic-fallback";
}

export function getAiMaxOutputTokens() {
  const value = Number(process.env.AI_MAX_OUTPUT_TOKENS ?? DEFAULT_MAX_OUTPUT_TOKENS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_MAX_OUTPUT_TOKENS;
}

export function hasLiveAiCredentials() {
  return getLiveAiModels().length > 0;
}

export function getConfiguredGroqModelName(env: Record<string, string | undefined> = process.env) {
  return env.GROQ_MODEL ?? DEFAULT_GROQ_MODEL;
}

export function isKnownUnsupportedGroqStructuredOutputModel(modelName: string) {
  return UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS.has(modelName);
}

function getLocalProvider() {
  const configured = process.env.AI_PROVIDER_BASE_URL;
  if (!configured) return null;
  if (!["development", "test"].includes(process.env.NODE_ENV ?? ""))
    throw new Error("Custom AI endpoint is forbidden outside development/test.");
  const url = new URL(configured);
  if (url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname) || url.username || url.password || url.search || url.hash)
    throw new Error("Custom AI endpoint requires a literal loopback HTTP address.");
  const provider = createGroq({ baseURL: url.href.replace(/\/$/, ""), apiKey: "synthetic-local", fetch: (input, init) => fetch(input, { ...init, redirect: "error" }) });
  return { name: "groq/synthetic", model: provider("synthetic") };
}

export function getConfiguredOpenRouterModelName(env: Record<string, string | undefined> = process.env) {
  return env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL;
}
export function isFreeOpenRouterModel(model: string) {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._:-]+:free$/.test(model);
}
