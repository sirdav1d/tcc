import { AI_USAGE_TIME_ZONE } from "@/constants/ai-usage";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

export function formatAiUsageNumber(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function formatAiUsageCompactNumber(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatAiUsageUsd(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: value > 0 && value < 0.01 ? 4 : 2,
  }).format(value);
}

export function formatAiUsageDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: AI_USAGE_TIME_ZONE,
  }).format(new Date(value));
}

export function formatAiUsageChartDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: AI_USAGE_TIME_ZONE,
  }).format(new Date(`${value}T12:00:00Z`));
}

export function formatAiUsageCost(
  report: Pick<PersonalAiUsageReport, "estimatedCostUsd" | "hasUnknownCosts">
) {
  if (report.estimatedCostUsd === null) {
    return report.hasUnknownCosts ? "Aguardando confirmação" : "Sem custo confirmado";
  }
  const confirmed = formatAiUsageUsd(report.estimatedCostUsd);
  return report.hasUnknownCosts ? `${confirmed} + pendente` : confirmed;
}
