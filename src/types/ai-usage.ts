export type AiUsagePeriod = { start: string; end: string; renewsAt: string };
export type AiActivity = "tenant-configuration" | "level-zero-examples" | "level-two-material" | "level-three-material" | "simulation";
export type AiUsageErrorCode = "ai-limit-reached" | "ai-operation-active" | "ai-usage-pending" | "ai-usage-unavailable";
export type AiUsageErrorPayload = {
  code: AiUsageErrorCode;
  error: string;
  limit: number | null;
  used: number | null;
  renewsAt: string | null;
  href: "/perfil";
};
export type AiAttemptUsage = {
  attemptId: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number | null;
  durationMs: number;
  ttfbMs: number | null;
};
export type PersonalAiUsageRecord = {
  id: string;
  createdAt: string;
  model: string;
  activity: AiActivity | "historical";
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
  ttfbMs: number | null;
};
export type PersonalAiUsageReport = {
  period: AiUsagePeriod;
  monthlyTokenLimit: number | null;
  totalTokens: number;
  remainingTokens: number | null;
  estimatedCostUsd: number | null;
  hasUnknownCosts: boolean;
  ttfbP95Ms: number | null;
  daily: Array<{ date: string; tokens: number }>;
  records: PersonalAiUsageRecord[];
  totalRecords: number;
  page: number;
  pageSize: number;
  pendingAttempts: number;
  activeAttempts: number;
};
