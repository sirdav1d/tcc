import type { AnalyticsSources, AnalyticsDateRange } from "@/types/analytics";
import { buildGaps } from "./gaps";
import { readAssessmentEvents, gapLabel } from "./assessments";
import { buildPatienceTrend } from "./patience";
import type { AnalyticsSnapshot } from "@/types/domain";

export const emptyAnalytics: AnalyticsSnapshot = {
  activeSdrs: 0, averagePatienceRetention: null, bossWinRate: null, aiTokensUsed: 0,
  averageCostPerSession: null, ttfbP95Ms: null, gaps: [], patienceTrend: [],
  progressByLevel: Array.from({ length: 6 }, (_, level) => ({ level: `N${level}`, completed: 0, inProgress: 0 })),
};

// For already scoped sources. The live adapter obtains aggregates directly from the database.
export function buildLiveAnalyticsSnapshot(sources: AnalyticsSources, fallback: AnalyticsSnapshot = emptyAnalytics, range?: AnalyticsDateRange): AnalyticsSnapshot {
  const terminal = sources.sessions.filter((session) => ["completed", "game_over"].includes(session.status) && ["simulation", "boss"].includes(session.phase));
  const usage = sources.aiUsage.filter((row) => row.provider !== "accounting-marker");
  const bosses = terminal.filter((session) => session.phase === "boss");
  const assessments = readAssessmentEvents(sources.telemetry);
  return {
    ...fallback,
    activeSdrs: new Set(sources.sessions.map((session) => session.userId)).size,
    aiTokensUsed: usage.reduce((sum, row) => sum + row.promptTokens + row.completionTokens, 0),
    averageCostPerSession: averageSessionCost(usage),
    averagePatienceRetention: roundedAverage(terminal.map((session) => session.patienceCurrent)),
    bossWinRate: roundedAverage(bosses.map((session) => session.status === "completed" ? 100 : 0)),
    ttfbP95Ms: percentile(usage.map((row) => row.ttfbMs).filter((value): value is number => value !== null).sort((a,b) => a-b)),
    gaps: buildGaps(assessments).map((gap) => ({ ...gap, label: gapLabel(gap.code) })),
    progressByLevel: buildProgressByLevel(sources.journeys),
    patienceTrend: range ? buildPatienceTrend(terminal, range) : [],
    progressBasis: "current-journey-at-snapshot",
  };
}
function roundedAverage(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
}
function averageSessionCost(usage: AnalyticsSources["aiUsage"]) {
  const rows = usage.filter((row) => row.sessionId);
  if (!rows.length || rows.some((row) => row.estimatedCostUsd === null)) return null;
  const count = new Set(rows.map((row) => row.sessionId)).size;
  return Number((rows.reduce((sum, row) => sum + row.estimatedCostUsd!, 0) / count).toFixed(4));
}
function percentile(values: number[]) {
  return values.length ? values[Math.ceil(values.length * 0.95) - 1] : null;
}
function buildProgressByLevel(journeys: AnalyticsSources["journeys"]) {
  const progress = Array.from({ length: 6 }, () => ({ completed: 0, inProgress: 0 }));

  for (const journey of journeys) {
    const completedLevels = numberArray(journey.completedLevels);

    for (const level of completedLevels) {
      if (progress[level]) progress[level].completed += 1;
    }

    if (!completedLevels.includes(journey.currentLevel) && progress[journey.currentLevel]) {
      progress[journey.currentLevel].inProgress += 1;
    }
  }

  return progress.map((counts, level) => ({ level: `N${level}`, ...counts }));
}

function numberArray(value: unknown) {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is number => typeof item === "number"))] : [];
}
