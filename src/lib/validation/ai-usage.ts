import { z } from "zod";

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const measured = z.number().nonnegative().nullable();
const date = z.string().datetime({ offset: true });
export const aiUsageErrorPayloadSchema = z.object({
  code: z.enum(["ai-limit-reached", "ai-operation-active", "ai-usage-pending", "ai-usage-unavailable"]),
  error: z.string(),
  limit: count.nullable(),
  used: count.nullable(),
  renewsAt: date.nullable(),
  href: z.literal("/perfil"),
});
export const personalAiUsageReportSchema = z.object({
  period: z.object({ start: date, end: date, renewsAt: date }),
  monthlyTokenLimit: count.nullable(), totalTokens: count, remainingTokens: count.nullable(),
  estimatedCostUsd: measured, hasUnknownCosts: z.boolean(), ttfbP95Ms: measured,
  daily: z.array(z.object({ date: z.string().date(), tokens: count })),
  records: z.array(z.object({ id: z.string().uuid(), createdAt: date, model: z.string(),
    activity: z.enum(["simulation", "level-zero-examples", "level-two-material", "level-three-material", "tenant-configuration", "historical"]),
    promptTokens: count, completionTokens: count, totalTokens: count, estimatedCostUsd: measured, ttfbMs: measured })),
  totalRecords: count, page: count.positive(), pageSize: count.positive(), pendingAttempts: count, activeAttempts: count,
});
