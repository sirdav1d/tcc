import type { IcpCriteria, TenantConfig } from "@/types/domain";
import type { SALES_FRAMEWORK } from "@/constants/sales-framework";

export type TenantConfigPayload = Omit<TenantConfig, "id" | "tenantId" | "updatedAt" | "salesFramework"> & { salesFramework: typeof SALES_FRAMEWORK };

export type TenantConfigDraft = {
  market: string | null;
  idealCustomerProfile: string | null;
  productPainPoints: string[] | null;
  commonObjections: string[] | null;
  averageTicket: number | null;
  decisionCriteria: string[] | null;
  icpCriteria: IcpCriteria | null;
  // Optional: null means nobody answered yet, and the context is complete without it.
  offerConditions: string[] | null;
};

export type TenantConfigMessage = { role: "user" | "assistant"; content: string };
export type TenantConfigManager = { name: string; avatarSrc?: string };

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
