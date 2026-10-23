import type { AnalyticsDateRange } from "@/types/analytics";

export function analyticsPeriodLabel(range: AnalyticsDateRange) {
  const formatter = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  const last = new Date(`${range.toDateInclusive!}T12:00:00Z`);
  const label = range.fromDate ? formatter.formatRange(new Date(`${range.fromDate}T12:00:00Z`), last) : `Até ${formatter.format(last)}`;
  return label.replaceAll(" de ", " ").replaceAll(".", "").replace(/\s+/gu, " ");
}
