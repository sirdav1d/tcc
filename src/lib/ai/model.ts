import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createGateway, simulateStreamingMiddleware, wrapLanguageModel, type LanguageModelMiddleware } from "ai";

import { AI_GATEWAY_FREE_MODELS, AI_GATEWAY_REASONING_MODELS, AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS, DEFAULT_NVIDIA_MODEL, NVIDIA_API_BASE_URL, NVIDIA_FALLBACK_MODELS, DEFAULT_GROQ_MODEL, GROQ_FALLBACK_MODELS, DEFAULT_OPENROUTER_MODEL, OPENROUTER_FALLBACK_MODELS, OPENROUTER_REASONING_MODELS, DEFAULT_MAX_OUTPUT_TOKENS, UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS } from "@/constants/ai";
import { availableFirst, routedFetch } from "@/lib/ai/model-routing";

export function getLiveAiModels() {
  const localModel = getLocalProvider();
  if (localModel) return [localModel];
  const candidates = [];

  if (process.env.NVIDIA_API_KEY) {
    for (const modelName of new Set([process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL, ...NVIDIA_FALLBACK_MODELS])) {
      const name = `nvidia/${modelName.replace(/^nvidia\//, "")}`;
      const nvidia = createOpenAICompatible({
        name: "nvidia",
        apiKey: process.env.NVIDIA_API_KEY,
        baseURL: NVIDIA_API_BASE_URL,
        supportsStructuredOutputs: true,
        includeUsage: true,
        fetch: routedFetch(name),
        transformRequestBody: (body) => ({ ...body, chat_template_kwargs: { enable_thinking: false } }),
      });
      candidates.push({ name, model: nvidia(modelName) });
    }
  }

  if (process.env.GROQ_API_KEY) {
    for (const modelName of new Set([getConfiguredGroqModelName(), ...GROQ_FALLBACK_MODELS])) {
      if (isKnownUnsupportedGroqStructuredOutputModel(modelName)) continue;
      const name = `groq/${modelName}`;
      candidates.push({
        name,
        // Groq supports json_schema only without streaming.
        model: wrapLanguageModel({
          model: createGroq({ fetch: routedFetch(name) })(modelName),
          middleware: simulateStreamingMiddleware(),
        }),
      });
    }
  }

  if (process.env.OPENROUTER_API_KEY) {
    // A paid model in the configuration is skipped, never called, and the free ones still answer.
    for (const modelName of new Set([getConfiguredOpenRouterModelName(), DEFAULT_OPENROUTER_MODEL, ...OPENROUTER_FALLBACK_MODELS])) {
      if (!isFreeOpenRouterModel(modelName)) continue;
      const name = `openrouter/${modelName}`;
      const openrouter = createOpenRouter({
        apiKey: process.env.OPENROUTER_API_KEY,
        fetch: routedFetch(name),
        appName: "Serious Game SDR",
        appUrl: process.env.NEXT_PUBLIC_APP_URL,
      });
      const reasoning = OPENROUTER_REASONING_MODELS.has(modelName) ? { effort: "low" as const, exclude: true } : { enabled: false, effort: "none" as const };
      candidates.push({ name, model: openrouter(modelName, { reasoning }) });
    }
  }

  if (process.env.AI_GATEWAY_API_KEY) {
    for (const modelName of AI_GATEWAY_FREE_MODELS) {
      const name = `vercel/${modelName}`;
      const gateway = createGateway({ apiKey: process.env.AI_GATEWAY_API_KEY, fetch: routedFetch(name) });
      candidates.push({ name, model: wrapLanguageModel({ model: gateway(modelName), middleware: gatewayMiddleware(modelName) }) });
    }
  }

  return availableFirst(candidates);
}

function gatewayMiddleware(modelName: string): LanguageModelMiddleware {
  return {
    transformParams: async ({ params }) => {
      const reasoning = AI_GATEWAY_REASONING_MODELS.has(modelName) ? "low" as const : "none" as const;
      const schema = params.responseFormat?.type === "json" ? params.responseFormat.schema : undefined;
      if (!schema || !AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS.has(modelName)) return { ...params, reasoning };
      const content = `Responda somente com um objeto JSON que siga exatamente este JSON Schema:\n${JSON.stringify(schema)}`;
      return { ...params, reasoning, prompt: [{ role: "system" as const, content }, ...params.prompt] };
    },
  };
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
