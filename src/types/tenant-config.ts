export type TenantConfigDraft = {
  market: string | null;
  idealCustomerProfile: string | null;
  productPainPoints: string[] | null;
  commonObjections: string[] | null;
  averageTicket: number | null;
  decisionCriteria: string[] | null;
};

export type TenantConfigMessage = { role: "user" | "assistant"; content: string };

export type TenantConfigTurnResult =
  | { ok: true; draft: TenantConfigDraft; deferredFields: Array<keyof TenantConfigDraft>; reply: string }
  | { ok: false; error: string; aiUsage?: import("@/types/ai-usage").AiUsageErrorPayload };

export type TenantConfigAiUsage = {
  attemptId?: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number | null;
  durationMs: number;
};
