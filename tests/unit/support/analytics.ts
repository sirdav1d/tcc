import type { AnalyticsSnapshot } from "@/types/domain";

export const emptyAnalytics: AnalyticsSnapshot = {
  activeSdrs: 0,
  averagePatienceRetention: null,
  bossWinRate: null,
  aiTokensUsed: 0,
  averageCostPerSession: null,
  ttfbP95Ms: null,
  gaps: [],
  patienceTrend: [],
  progressByLevel: Array.from({ length: 6 }, (_, level) => ({
    level: `N${level}`,
    completed: 0,
    inProgress: 0,
  })),
};
