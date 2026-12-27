import {
  getConfiguredGroqModelName, getConfiguredOpenRouterModelName, isFreeOpenRouterModel,
  isKnownUnsupportedGroqStructuredOutputModel,
} from "@/lib/ai/model";

type EnvSource = Record<string, string | undefined>;

export type ReadinessStatus = "ready" | "warning" | "blocked";

export type ReadinessCheck = {
  id: string;
  title: string;
  status: ReadinessStatus;
  summary: string;
  missingEnv: string[];
  details: string[];
};

export type OperationalReadinessSnapshot = {
  status: ReadinessStatus;
  generatedAt: string;
  checks: ReadinessCheck[];
};

export function getOperationalReadiness(
  env: EnvSource = process.env,
  now = new Date()
): OperationalReadinessSnapshot {
  const checks = [
    supabaseReadiness(env),
    aiReadiness(env),
  ];

  return {
    status: aggregateStatus(checks),
    generatedAt: now.toISOString(),
    checks,
  };
}

function supabaseReadiness(env: EnvSource): ReadinessCheck {
  const missingEnv = missing(env, [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ]);

  return {
    id: "supabase",
    title: "Supabase Auth e PostgreSQL",
    status: missingEnv.length === 0 ? "ready" : "blocked",
    summary:
      missingEnv.length === 0
        ? "Auth, cliente público e cliente service-role estão configurados."
        : "Supabase ainda não está completo para fluxos autenticados e operações administrativas.",
    missingEnv,
    details: [
      "A chave pública alimenta Supabase Auth no browser e SSR.",
      "A service role é obrigatória para operações administrativas server-side.",
    ],
  };
}

function aiReadiness(env: EnvSource): ReadinessCheck {
  const missingEnv = missing(env, ["NVIDIA_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "CLOUDFLARE_API_KEY", "CLOUDFLARE_ACCOUNT_ID", "AI_GATEWAY_API_KEY"]);
  const groqModel = getConfiguredGroqModelName(env);
  const groqStructuredOutputUnsupported =
    hasValue(env.GROQ_API_KEY) && isKnownUnsupportedGroqStructuredOutputModel(groqModel);
  const openRouterModel = getConfiguredOpenRouterModelName(env);
  const fallbackIsFree = isFreeOpenRouterModel(openRouterModel);
  const aiLiveEnabled = env.AI_LIVE_MODE === "true";
  const input: AiReadinessInput = {
    aiLiveEnabled,
    fallbackIsFree,
    groqStructuredOutputUnsupported,
    missingEnv,
  };

  return {
    id: "ai",
    title: "IA via NVIDIA/Groq/Cloudflare/OpenRouter/Vercel AI Gateway",
    status: aiReadinessStatus(input),
    summary: buildAiSummary(input),
    missingEnv,
    details: [
      "NVIDIA NIM é o provider principal quando `NVIDIA_API_KEY` está presente; Groq é a primeira alternativa.",
      ...(groqStructuredOutputUnsupported
        ? [`GROQ_MODEL=${groqModel} não suporta saída estruturada json_schema.`]
        : []),
      "OpenRouter deve permanecer apenas como fallback com modelo gratuito terminado em `:free`.",
      "O AI Gateway da Vercel é o último fallback e usa somente os modelos gratuitos de `src/constants/ai.ts`.",
      ...(fallbackIsFree ? [] : ["`OPENROUTER_MODEL` precisa apontar para um modelo gratuito `:free`."]),
    ],
  };
}

function aiReadinessStatus(input: AiReadinessInput): ReadinessStatus {
  if (hasAiBlocker(input)) return "blocked";
  return input.aiLiveEnabled ? "ready" : "warning";
}

function hasAiBlocker(input: AiReadinessInput) {
  return [
    input.missingEnv.length > 0,
    input.groqStructuredOutputUnsupported,
    !input.fallbackIsFree,
  ].some(Boolean);
}

function missing(env: EnvSource, names: string[]) {
  return names.filter((name) => !hasValue(env[name]));
}

function hasValue(value: string | undefined) {
  return typeof value === "string" && value.trim().length > 0;
}

function aggregateStatus(checks: ReadinessCheck[]): ReadinessStatus {
  if (checks.some((check) => check.status === "blocked")) return "blocked";
  if (checks.some((check) => check.status === "warning")) return "warning";
  return "ready";
}

type AiReadinessInput = {
  aiLiveEnabled: boolean;
  fallbackIsFree: boolean;
  groqStructuredOutputUnsupported: boolean;
  missingEnv: string[];
};

function buildAiSummary(input: AiReadinessInput) {
  if (input.missingEnv.length > 0) {
    return "Credenciais de IA ainda não estão completas.";
  }

  if (input.groqStructuredOutputUnsupported) {
    return "Modelo Groq configurado não suporta saída estruturada exigida pelo simulador.";
  }

  if (!input.fallbackIsFree) {
    return "OpenRouter está configurado, mas o fallback precisa ser um modelo gratuito.";
  }

  if (!input.aiLiveEnabled) {
    return "Credenciais existem, mas `AI_LIVE_MODE` está desativado; simulações usam fallback determinístico.";
  }

  return "NVIDIA principal e os fallbacks Groq, OpenRouter gratuito e Vercel AI Gateway gratuito estão configurados.";
}
