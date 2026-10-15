import { ANALYTICS_CALENDAR_DAY_MS, ANALYTICS_TIME_ZONE } from "@/constants/analytics";
const calendar = new Intl.DateTimeFormat("en-CA", { timeZone: ANALYTICS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
export function calendarDate(value: Date | string) { return calendar.format(new Date(value)); }
export function addCalendarDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function calendarBoundary(day: string) {
  // Find the first existing instant of the civil day, including historical DST at midnight.
  let low = new Date(`${day}T00:00:00Z`).getTime() - ANALYTICS_CALENDAR_DAY_MS;
  let high = low + 2 * ANALYTICS_CALENDAR_DAY_MS;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (calendarDate(new Date(middle)) < day) low = middle + 1;
    else high = middle;
  }
  return new Date(low).toISOString();
}
