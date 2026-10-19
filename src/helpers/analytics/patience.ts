import { addCalendarDays, calendarDate } from "./calendar";
import type { AnalyticsDateRange } from "@/types/analytics";
export function buildPatienceTrend(samples: Array<{ completedAt: string | null; patienceCurrent: number }>, range: AnalyticsDateRange) {
  const days = new Map<string, number[]>();
  for (const sample of samples) {
    if (!sample.completedAt) continue;
    const day = calendarDate(sample.completedAt);
    days.set(day, [...(days.get(day) ?? []), sample.patienceCurrent]);
  }
  const from = range.fromDate ?? (range.from ? calendarDate(range.from) : [...days.keys()].sort()[0]);
  const to = range.toDateInclusive ?? (range.toExclusive ? addCalendarDays(calendarDate(range.toExclusive), -1) : from);
  if (!from || !to) return [];
  const result: Array<{ day: string; average: number | null; samples: number }> = [];
  for (let day = from; day <= to; day = addCalendarDays(day, 1)) {
    const values = days.get(day) ?? [];
    result.push({ day, samples: values.length, average: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null });
  }
  return result;
}
