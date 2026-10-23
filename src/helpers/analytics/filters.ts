import { ANALYTICS_DEFAULT_DAYS, ANALYTICS_PRESET_DAYS } from "@/constants/analytics";
import { addCalendarDays, calendarBoundary, calendarDate } from "./calendar";
import type { AnalyticsDateRange } from "@/types/analytics";

export class AnalyticsRangeError extends Error {
  constructor() { super("Invalid analytics range"); this.name = "AnalyticsRangeError"; }
}

export function parseAnalyticsDateRange(input: URLSearchParams | Record<string, string | string[] | undefined>, now = new Date()): AnalyticsDateRange {
  const period = readParam(input, "period");
  let from = readParam(input, "from");
  let to = readParam(input, "to");
  if (period && (from || to)) throw new AnalyticsRangeError();
  if (period && !Object.hasOwn(ANALYTICS_PRESET_DAYS, period)) throw new AnalyticsRangeError();
  validateDate(from); validateDate(to);
  const selectedPeriod = period || (!from && !to ? `${ANALYTICS_DEFAULT_DAYS}d` : undefined);
  const today = calendarDate(now);
  if (period || (!from && !to)) {
    const days = ANALYTICS_PRESET_DAYS[period as keyof typeof ANALYTICS_PRESET_DAYS] ?? ANALYTICS_DEFAULT_DAYS;
    from = addCalendarDays(today, 1 - days); to = today;
  }
  to ||= today;
  if (from && from > to) throw new AnalyticsRangeError();
  const toExclusive = calendarBoundary(addCalendarDays(to, 1));
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  query.set("to", to);
  return { period: selectedPeriod, from: from ? calendarBoundary(from) : undefined,
    toExclusive, fromDate: from || undefined, toDateInclusive: to,
    label: `${from ? "Desde " + from : "Histórico"} - Até ${to}`, query: query.toString() };
}
function validateDate(value: string) {
  if (!value) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AnalyticsRangeError();
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new AnalyticsRangeError();
}
function readParam(input: URLSearchParams | Record<string, string | string[] | undefined>, key: string): string {
  if (input instanceof URLSearchParams) {
    const values = input.getAll(key);
    if (values.length > 1) throw new AnalyticsRangeError();
    return values[0] ?? "";
  }
  const value = input[key];
  if (Array.isArray(value)) throw new AnalyticsRangeError();
  return value ?? "";
}
