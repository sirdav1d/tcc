import { OVERVIEW_WEEK_DAYS } from "@/constants/overview";
import { ANALYTICS_CALENDAR_DAY_MS } from "@/constants/analytics";
import { addCalendarDays, calendarDate } from "@/helpers/analytics/calendar";
import { buildOverviewGaps } from "@/helpers/analytics/overview-gaps";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { OverviewAssessmentSource, OverviewSellerSource, OverviewSessionSource, OverviewSnapshot, OverviewWeek } from "@/types/overview";

export function buildOverview(sellers: OverviewSellerSource[], sessions: OverviewSessionSource[], range: AnalyticsDateRange, assessments: OverviewAssessmentSource[] = []): OverviewSnapshot {
  const roster = new Set(sellers.map((seller) => seller.id));
  const evaluated = sessions.filter((session) => isEvaluated(session, range) && roster.has(session.user_id));
  const bySeller = Map.groupBy(evaluated, (session) => session.user_id);
  const wins = evaluated.filter((session) => session.status === "completed").length;
  return {
    evaluatedAttempts: evaluated.length, wins, winRate: percentage(wins, evaluated.length),
    averagePatienceRetention: averagePatience(evaluated),
    weeklyTraining: weeklyTraining(evaluated, range),
    gaps: buildOverviewGaps(evaluated, assessments),
    sellers: sellers.map((seller) => sellerSummary(seller, bySeller.get(seller.id) ?? [])),
  };
}

function isEvaluated(session: OverviewSessionSource, range: AnalyticsDateRange) {
  if (!session.completed_at || !["completed", "game_over"].includes(session.status)) return false;
  const completed = new Date(session.completed_at).getTime();
  return completed >= new Date(range.from ?? 0).getTime() && completed < new Date(range.toExclusive!).getTime();
}

function sellerSummary(seller: OverviewSellerSource, sessions: OverviewSessionSource[]) {
  const latest = sessions.reduce<string | null>((last, session) => !last || session.completed_at! > last ? session.completed_at : last, null);
  return {
    id: seller.id, name: seller.full_name?.trim() || seller.email.split("@")[0],
    currentLevel: seller.user_journey[0]?.current_level ?? 0, attempts: sessions.length,
    patience: averagePatience(sessions),
    winRate: percentage(sessions.filter((session) => session.status === "completed").length, sessions.length),
    lastTrainingAt: latest,
  };
}

function percentage(value: number, count: number) { return count ? Math.round(value * 100 / count) : null; }

function averagePatience(sessions: OverviewSessionSource[]) {
  return sessions.length ? Math.round(sessions.reduce((total, session) => total + session.patience_current, 0) / sessions.length) : null;
}

function weeklyTraining(sessions: OverviewSessionSource[], range: AnalyticsDateRange): OverviewWeek[] {
  const first = range.fromDate ?? sessions.map((session) => calendarDate(session.completed_at!)).sort()[0] ?? range.toDateInclusive!;
  const last = range.toDateInclusive!;
  const days = Math.round((Date.parse(last) - Date.parse(first)) / ANALYTICS_CALENDAR_DAY_MS) + 1;
  const weeks = Array.from({ length: Math.ceil(days / OVERVIEW_WEEK_DAYS) }, (_, index) => {
    const from = addCalendarDays(first, index * OVERVIEW_WEEK_DAYS);
    const to = addCalendarDays(first, Math.min(days - 1, (index + 1) * OVERVIEW_WEEK_DAYS - 1));
    return { label: weekLabel(from, to), wins: 0, losses: 0 };
  });
  for (const session of sessions) {
    const day = calendarDate(session.completed_at!);
    const index = Math.floor((Date.parse(day) - Date.parse(first)) / ANALYTICS_CALENDAR_DAY_MS / OVERVIEW_WEEK_DAYS);
    const week = weeks[index];
    if (session.status === "completed") week.wins += 1;
    else week.losses += 1;
  }
  return weeks;
}

function weekLabel(from: string, to: string) {
  const date = (day: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(" de ", " ").replace(".", "");
  return `${date(from)}–${date(to)}`;
}
