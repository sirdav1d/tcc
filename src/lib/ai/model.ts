import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createGateway, simulateStreamingMiddleware, wrapLanguageModel, type LanguageModelMiddleware } from "ai";

import { AI_MAIN_MODEL_TIMEOUT_MS, AI_GATEWAY_FREE_MODELS, AI_GATEWAY_REASONING_MODELS, AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS, DEFAULT_NVIDIA_MODEL, NVIDIA_API_BASE_URL, NVIDIA_FALLBACK_MODELS, DEFAULT_GROQ_MODEL, GROQ_FALLBACK_MODELS, DEFAULT_OPENROUTER_MODEL, OPENROUTER_FALLBACK_MODELS, OPENROUTER_REASONING_MODELS, DEFAULT_MAX_OUTPUT_TOKENS, STRONGEST_JUDGE_MODEL, WEAKEST_JUDGE_MODEL, UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS } from "@/constants/ai";
import { availableFirst, routedFetch } from "@/lib/ai/model-routing";
import type { TurnKind } from "@/types/simulation";

export function getLiveAiModels() {
  const localModel = getLocalProvider();
  if (localModel) return [localModel];
  const candidates = [];

  const nvidiaModel = process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL;
  if (process.env.NVIDIA_API_KEY) candidates.push(nvidiaCandidate(nvidiaModel, AI_MAIN_MODEL_TIMEOUT_MS));

  if (process.env.GROQ_API_KEY) {
    for (const modelName of new Set([getConfiguredGroqModelName(), ...GROQ_FALLBACK_MODELS])) {
      if (isKnownUnsupportedGroqStructuredOutputModel(modelName)) continue;
      const name = `groq/${modelName}`;
      candidates.push({
        name,
        // Groq supports json_schema only without streaming.
        model: wrapLanguageModel({
          model: createGroq({ fetch: routedFetch(name) })(modelName),
          middleware: [simulateStreamingMiddleware(), lowReasoning],
        }),
      });
    }
  }

  // After Groq: when NVIDIA refuses its main model, the other ones on the same key tend to be slow too.
  if (process.env.NVIDIA_API_KEY) candidates.push(...NVIDIA_FALLBACK_MODELS.filter((modelName) => modelName !== nvidiaModel).map((modelName) => nvidiaCandidate(modelName)));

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

// The reasoning counts against the output limit: at the default effort it left the reply cut in the middle, and Groq refused it.
const lowReasoning: LanguageModelMiddleware = { transformParams: async ({ params }) => ({ ...params, reasoning: "low" }) };

function nvidiaCandidate(modelName: string, timeoutMs?: number) {
  const name = `nvidia/${modelName.replace(/^nvidia\//, "")}`;
  const nvidia = createOpenAICompatible({
    name: "nvidia",
    apiKey: process.env.NVIDIA_API_KEY,
    baseURL: NVIDIA_API_BASE_URL,
    supportsStructuredOutputs: true,
    includeUsage: true,
    fetch: routedFetch(name, timeoutMs),
    transformRequestBody: (body) => ({ ...body, chat_template_kwargs: { enable_thinking: false } }),
  });
  return { name, model: nvidia(modelName) };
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

// A wrong verdict costs the player the attempt, so the diagnosis goes to the best judges first, even when they are slower.
export function getJudgeAiModels() {
  const rank = ({ name }: { name: string }) => name.includes(STRONGEST_JUDGE_MODEL) ? 0 : name.includes(WEAKEST_JUDGE_MODEL) ? 2 : 1;
  return availableFirst(getLiveAiModels().toSorted((left, right) => rank(left) - rank(right)));
}

export function getPrimaryAiModelName(kind?: TurnKind) {
  return (kind === "diagnosis" ? getJudgeAiModels() : getLiveAiModels())[0]?.name ?? "deterministic-fallback";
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
