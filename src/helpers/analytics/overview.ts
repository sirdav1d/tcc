import { OVERVIEW_WEEK_DAYS } from "@/constants/overview";
import { ANALYTICS_CALENDAR_DAY_MS } from "@/constants/analytics";
import { addCalendarDays, calendarDate } from "@/helpers/analytics/calendar";
import { LEVEL_IDS } from "@/constants/levels";
import { getProfileAvatar } from "@/helpers/profile-avatar";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { OverviewAssessmentSource, OverviewSeller, OverviewSellerSource, OverviewSessionSource, OverviewSnapshot, OverviewWeek } from "@/types/overview";

export function buildOverview(sellers: OverviewSellerSource[], sessions: OverviewSessionSource[], range: AnalyticsDateRange, assessments: OverviewAssessmentSource[] = []): OverviewSnapshot {
  const roster = new Set(sellers.map((seller) => seller.id));
  const evaluated = sessions.filter((session) => isEvaluated(session, range) && roster.has(session.user_id));
  const bySeller = Map.groupBy(evaluated, (session) => session.user_id);
  const won = evaluated.filter(isWon);
  const turnCounts = countTurns(assessments);
  const averages = completionAverages(won, turnCounts);
  const summaries = sellers.map((seller) => sellerSummary(seller, bySeller.get(seller.id) ?? [], turnCounts));
  return {
    evaluatedAttempts: evaluated.length, wins: won.length, winRate: percentage(won.length, evaluated.length),
    averageMessagesToComplete: averages.messages, averageActiveMsToComplete: averages.activeMs,
    weeklyTraining: weeklyTraining(evaluated, range),
    journeyProgress: journeyProgress(summaries),
    sellers: summaries,
  };
}

function isEvaluated(session: OverviewSessionSource, range: AnalyticsDateRange) {
  if (!session.completed_at || !["completed", "game_over"].includes(session.status)) return false;
  const completed = new Date(session.completed_at).getTime();
  return completed >= new Date(range.from ?? 0).getTime() && completed < new Date(range.toExclusive!).getTime();
}

function isWon(session: OverviewSessionSource) { return session.status === "completed"; }

function sellerSummary(seller: OverviewSellerSource, sessions: OverviewSessionSource[], turnCounts: Map<string, number>) {
  const won = sessions.filter(isWon);
  const averages = completionAverages(won, turnCounts);
  const latest = sessions.reduce<string | null>((last, session) => !last || session.completed_at! > last ? session.completed_at : last, null);
  return {
    id: seller.id, name: seller.full_name?.trim() || seller.email.split("@")[0],
    currentLevel: seller.user_journey[0]?.current_level ?? 0, attempts: sessions.length,
    averageMessages: averages.messages, averageActiveMs: averages.activeMs,
    winRate: percentage(won.length, sessions.length),
    lastTrainingAt: latest,
    avatar: getProfileAvatar(seller.avatar_id)?.src,
  };
}

function journeyProgress(sellers: OverviewSeller[]) {
  const byLevel = Map.groupBy(sellers, (seller) => seller.currentLevel);
  return LEVEL_IDS.map((level) => ({ level, sellers: byLevel.get(level)?.length ?? 0 }));
}

function percentage(value: number, count: number) { return count ? Math.round(value * 100 / count) : null; }

function countTurns(assessments: OverviewAssessmentSource[]) {
  const counts = new Map<string, number>();
  for (const turn of assessments) counts.set(turn.session_id, (counts.get(turn.session_id) ?? 0) + 1);
  return counts;
}

function completionAverages(won: OverviewSessionSource[], turnCounts: Map<string, number>) {
  let messages = 0, withTurns = 0, activeMs = 0;
  for (const session of won) {
    activeMs += session.active_elapsed_ms;
    const turns = turnCounts.get(session.id);
    if (turns === undefined) continue;
    messages += turns;
    withTurns += 1;
  }
  return { messages: average(messages, withTurns), activeMs: average(activeMs, won.length) };
}

function average(total: number, count: number) { return count ? Math.round(total / count) : null; }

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
