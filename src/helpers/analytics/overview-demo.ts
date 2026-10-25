import { OVERVIEW_DEMO_GAPS, OVERVIEW_DEMO_SELLERS } from "@/constants/overview";
import { ANALYTICS_CALENDAR_DAY_MS } from "@/constants/analytics";
import { addCalendarDays } from "@/helpers/analytics/calendar";
import { buildOverview } from "@/helpers/analytics/overview";
import type { AnalyticsDateRange } from "@/types/analytics";

export function createDemoOverview(range: AnalyticsDateRange) {
  const last = range.toDateInclusive!;
  const days = Math.max(1, Math.round((Date.parse(last) - Date.parse(range.fromDate ?? last)) / ANALYTICS_CALENDAR_DAY_MS) + 1);
  const sellers = OVERVIEW_DEMO_SELLERS.map((seller, index) => ({ id: `demo-seller-${index}`, full_name: seller.name, email: "demo@example.test", user_journey: [{ current_level: seller.level }] }));
  const sessions = OVERVIEW_DEMO_SELLERS.flatMap((seller, index) => Array.from({ length: seller.attempts }, (_, attempt) => ({
    id: `demo-${index}-${attempt}`, user_id: sellers[index].id,
    level_id: seller.level,
    status: attempt < seller.wins ? "completed" : "game_over", active_elapsed_ms: seller.activeMs,
    completed_at: `${addCalendarDays(last, -((attempt + index) % days))}T13:00:00Z`,
  })));
  const assessments = OVERVIEW_DEMO_SELLERS.flatMap((seller, index) => Array.from({ length: seller.wins * seller.messages }, (_, turn) => ({
    session_id: `demo-${index}-${Math.floor(turn / seller.messages)}`, ordinal: turn % seller.messages + 1, evaluation: null,
  })));
  const snapshot = buildOverview(sellers, sessions, range, assessments);
  return { ...snapshot, gaps: OVERVIEW_DEMO_GAPS, sellers: snapshot.sellers.map((seller, index) => ({ ...seller, avatar: OVERVIEW_DEMO_SELLERS[index].slug ? `/illustrations/avatars/${OVERVIEW_DEMO_SELLERS[index].slug}.webp` : undefined })) };
}
