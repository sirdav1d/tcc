import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createGateway, simulateStreamingMiddleware, wrapLanguageModel, type LanguageModelMiddleware } from "ai";

import { AI_MAIN_MODEL_TIMEOUT_MS, AI_GATEWAY_FREE_MODELS, AI_GATEWAY_REASONING_MODELS, AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS, CLOUDFLARE_JUDGE_MODEL, CLOUDFLARE_LEAD_MODEL, DEFAULT_NVIDIA_MODEL, NVIDIA_API_BASE_URL, NVIDIA_FALLBACK_MODELS, DEFAULT_GROQ_MODEL, GROQ_FALLBACK_MODELS, GROQ_FIRST_RESERVE_MODEL, GROQ_FIRST_RESERVE_OUTPUT_TOKENS, GROQ_FIRST_RESERVE_TEMPERATURE, DEFAULT_OPENROUTER_MODEL, OPENROUTER_FALLBACK_MODELS, OPENROUTER_REASONING_MODELS, DEFAULT_MAX_OUTPUT_TOKENS, GOOD_JUDGE_MODELS, STRONGEST_JUDGE_MODEL, WEAK_JUDGE_MODELS, UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS } from "@/constants/ai";
import { availableFirst, leadVoices, routedFetch } from "@/lib/ai/model-routing";
import type { TurnKind } from "@/types/simulation";

export function getLiveAiModels() {
  const localModel = getLocalProvider();
  if (localModel) return [localModel];
  const candidates = [];

  const nvidiaModel = process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL;
  if (process.env.NVIDIA_API_KEY) candidates.push(nvidiaCandidate(nvidiaModel, AI_MAIN_MODEL_TIMEOUT_MS));

  if (process.env.GROQ_API_KEY) {
    for (const modelName of new Set([GROQ_FIRST_RESERVE_MODEL, getConfiguredGroqModelName(), ...GROQ_FALLBACK_MODELS])) {
      if (isKnownUnsupportedGroqStructuredOutputModel(modelName)) continue;
      const name = `groq/${modelName}`;
      candidates.push({
        name,
        // Groq supports json_schema only without streaming.
        model: wrapLanguageModel({
          model: createGroq({ fetch: routedFetch(name) })(modelName),
          middleware: [simulateStreamingMiddleware(), modelName === GROQ_FIRST_RESERVE_MODEL ? firstReserveLimits : lowReasoning],
        }),
      });
    }
  }

  if (hasCloudflare()) candidates.push(cloudflareCandidate(CLOUDFLARE_LEAD_MODEL));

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

const firstReserveLimits: LanguageModelMiddleware = {
  transformParams: async ({ params }) => {
    const requested = params.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
    const { turn, leadCase } = GROQ_FIRST_RESERVE_OUTPUT_TOKENS;
    // No reasoning option: by default it does not reason, and told not to, it wrote worse replies.
    return { ...params, temperature: params.temperature ?? GROQ_FIRST_RESERVE_TEMPERATURE, maxOutputTokens: Math.min(requested, requested > DEFAULT_MAX_OUTPUT_TOKENS ? leadCase : turn) };
  },
};

// NVIDIA and Cloudflare speak the same protocol, and their models think by default, which would take the output limit.
function withoutThinking(name: string, options: { apiKey?: string; baseURL: string; timeoutMs?: number }) {
  return createOpenAICompatible({
    name: name.split("/")[0],
    apiKey: options.apiKey,
    baseURL: options.baseURL,
    supportsStructuredOutputs: true,
    includeUsage: true,
    fetch: routedFetch(name, options.timeoutMs),
    transformRequestBody: (body) => ({ ...body, chat_template_kwargs: { enable_thinking: false } }),
  });
}

function nvidiaCandidate(modelName: string, timeoutMs?: number) {
  const name = `nvidia/${modelName.replace(/^nvidia\//, "")}`;
  return { name, model: withoutThinking(name, { apiKey: process.env.NVIDIA_API_KEY, baseURL: NVIDIA_API_BASE_URL, timeoutMs })(modelName) };
}

const hasCloudflare = () => Boolean(process.env.CLOUDFLARE_API_KEY && process.env.CLOUDFLARE_ACCOUNT_ID);

function cloudflareCandidate(modelName: string) {
  const name = `cloudflare/${modelName}`;
  const baseURL = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`;
  // Workers AI supports a schema only without streaming.
  return { name, model: wrapLanguageModel({ model: withoutThinking(name, { apiKey: process.env.CLOUDFLARE_API_KEY, baseURL })(`@cf/${modelName}`), middleware: simulateStreamingMiddleware() }) };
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
  const isOneOf = (models: string[], name: string) => models.some((model) => name.includes(model));
  // The ones nobody measured stay between the good and the weak.
  const rank = ({ name }: { name: string }) => isOneOf([STRONGEST_JUDGE_MODEL], name) ? 0 : isOneOf(GOOD_JUDGE_MODELS, name) ? 1 : isOneOf(WEAK_JUDGE_MODELS, name) ? 3 : 2;
  // As the lead this one hangs, so it only judges.
  const judges = hasCloudflare() && !getLocalProvider() ? [...getLiveAiModels(), cloudflareCandidate(CLOUDFLARE_JUDGE_MODEL)] : getLiveAiModels();
  return availableFirst(judges.toSorted((left, right) => rank(left) - rank(right)));
}

// "sale" is any message of levels four and five: the model that starts the turn may be the one that speaks as the lead.
export function getPrimaryAiModelName(kind?: TurnKind | "sale") {
  const models = kind === "diagnosis" ? getJudgeAiModels() : getLiveAiModels();
  return (kind === "sale" ? leadVoices(models) : models)[0]?.name ?? "deterministic-fallback";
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
