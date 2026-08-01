import { demoAnalytics, demoTelemetry } from "@/constants/demo";
import type { AnalyticsSnapshot, TelemetryRecord } from "@/types/domain";

export type AnalyticsSources = {
  telemetry: TelemetryRecord[];
  aiUsage: Array<{
    sessionId: string | null;
    provider: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    estimatedCostUsd: number;
    ttfbMs: number | null;
  }>;
  journeys: Array<{
    userId: string;
    currentLevel: number;
    completedLevels: unknown;
  }>;
  sessions: Array<{
    userId: string;
    levelId: number;
    phase: string;
    status: string;
    patienceCurrent: number;
    attemptSeed?: string | null;
    personaContext?: unknown;
    completedAt: string | null;
    startedAt: string;
  }>;
};

export const emptyAnalytics: AnalyticsSnapshot = {
  activeSdrs: 0,
  averagePatienceRetention: 0,
  bossWinRate: 0,
  aiTokensUsed: 0,
  averageCostPerSession: 0,
  ttfbP95Ms: 0,
  gaps: [
    { label: "Perguntas superficiais", value: 0 },
    { label: "Objeção de preço", value: 0 },
    { label: "Autoridade não validada", value: 0 },
    { label: "Fechamento sem agenda", value: 0 },
  ],
  progressByLevel: [
    { level: "N0", completed: 0, inProgress: 0 },
    { level: "N1", completed: 0, inProgress: 0 },
    { level: "N2", completed: 0, inProgress: 0 },
    { level: "N3", completed: 0, inProgress: 0 },
    { level: "N4", completed: 0, inProgress: 0 },
    { level: "N5", completed: 0, inProgress: 0 },
  ],
  patienceTrend: [
    { day: "D-6", average: 0 },
    { day: "D-5", average: 0 },
    { day: "D-4", average: 0 },
    { day: "D-3", average: 0 },
    { day: "D-2", average: 0 },
    { day: "D-1", average: 0 },
    { day: "Hoje", average: 0 },
  ],
};

export function buildAnalyticsSnapshot(
  records: TelemetryRecord[] = demoTelemetry,
  fallback: AnalyticsSnapshot = demoAnalytics
): AnalyticsSnapshot {
  if (records.length === 0) {
    return fallback;
  }

  const ttfbValues = records
    .map((record) => readExtensionNumber(record, "ttfbMs"))
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => a - b);

  const tokenValues = records
    .map((record) => readExtensionNumber(record, "totalTokens"))
    .filter((value): value is number => typeof value === "number");

  const patienceValues = records
    .map((record) => readExtensionNumber(record, "patience"))
    .filter((value): value is number => typeof value === "number");

  const aiTokensUsed = tokenValues.reduce((sum, value) => sum + value, 0);

  return {
    ...fallback,
    aiTokensUsed,
    averagePatienceRetention: Math.round(
      patienceValues.reduce((sum, value) => sum + value, 0) /
        Math.max(1, patienceValues.length)
    ),
    ttfbP95Ms: percentile(ttfbValues, 0.95) ?? fallback.ttfbP95Ms,
  };
}

export function buildLiveAnalyticsSnapshot(
  sources: AnalyticsSources,
  fallback: AnalyticsSnapshot = emptyAnalytics
): AnalyticsSnapshot {
  const base = buildAnalyticsSnapshot(sources.telemetry, fallback);
  const aiTokensUsed = sources.aiUsage.reduce(
    (sum, row) => sum + row.promptTokens + row.completionTokens,
    0
  );
  const totalCost = sources.aiUsage.reduce(
    (sum, row) => sum + row.estimatedCostUsd,
    0
  );
  const sessionCount = new Set(
    sources.aiUsage.map((row) => row.sessionId).filter(Boolean)
  ).size;
  const usageTtfb = sources.aiUsage
    .map((row) => row.ttfbMs)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => a - b);
  const bossSessions = sources.sessions.filter(
    (session) =>
      session.phase === "boss" &&
      (session.status === "completed" || session.status === "game_over")
  );
  const bossWins = bossSessions.filter((session) => session.status === "completed").length;
  const activeSdrs = new Set([
    ...sources.journeys.map((journey) => journey.userId),
    ...sources.sessions.map((session) => session.userId),
  ]).size;

  return {
    ...base,
    activeSdrs,
    aiTokensUsed,
    averageCostPerSession:
      sessionCount > 0
        ? roundCostPerSession(totalCost / sessionCount)
        : base.averageCostPerSession,
    ttfbP95Ms: percentile(usageTtfb, 0.95) ?? base.ttfbP95Ms,
    bossWinRate:
      bossSessions.length > 0 ? Math.round((bossWins / bossSessions.length) * 100) : base.bossWinRate,
    gaps: buildGaps(sources.telemetry, base.gaps),
    progressByLevel: buildProgressByLevel(sources.journeys),
    patienceTrend: buildPatienceTrend(sources.sessions, base.patienceTrend),
  };
}

function roundCostPerSession(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }

  return Number(value < 0.01 ? value.toFixed(4) : value.toFixed(2));
}

function readExtensionNumber(record: TelemetryRecord, key: string) {
  const statement = record.xapiStatement as {
    result?: { extensions?: Record<string, unknown> };
  };
  const value = statement.result?.extensions?.[key];
  return typeof value === "number" ? value : undefined;
}

function percentile(values: number[], p: number) {
  if (values.length === 0) {
    return undefined;
  }

  const index = Math.min(values.length - 1, Math.ceil(values.length * p) - 1);
  return values[index];
}

function buildProgressByLevel(journeys: AnalyticsSources["journeys"]) {
  return Array.from({ length: 6 }, (_, level) => {
    const completed = journeys.filter((journey) =>
      numberArray(journey.completedLevels).includes(level)
    ).length;
    const inProgress = journeys.filter(
      (journey) => journey.currentLevel === level && !numberArray(journey.completedLevels).includes(level)
    ).length;

    return {
      level: `N${level}`,
      completed,
      inProgress,
    };
  });
}

function buildPatienceTrend(
  sessions: AnalyticsSources["sessions"],
  fallback: AnalyticsSnapshot["patienceTrend"]
) {
  if (sessions.length === 0) {
    return fallback;
  }

  const today = startOfDay(new Date());

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    const values = sessions
      .filter((session) => {
        const sourceDate = session.completedAt ?? session.startedAt;
        return sourceDate.slice(0, 10) === key;
      })
      .map((session) => session.patienceCurrent);

    return {
      day: index === 6 ? "Hoje" : `D-${6 - index}`,
      average:
        values.length > 0
          ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
          : 0,
    };
  });
}

function buildGaps(
  records: TelemetryRecord[],
  fallback: AnalyticsSnapshot["gaps"]
) {
  const counts = new Map<string, number>();

  for (const record of records) {
    const statement = record.xapiStatement as {
      verb?: { id?: string };
      result?: { extensions?: Record<string, unknown> };
    };
    const technique = statement.result?.extensions?.technique;
    if (typeof technique === "string") {
      counts.set(technique, (counts.get(technique) ?? 0) + 1);
    }

    const crmField = statement.result?.extensions?.field;
    const required = statement.result?.extensions?.required;
    const completed = statement.result?.extensions?.completed;
    if (
      statement.verb?.id === "cleared-crm-field" &&
      typeof crmField === "string" &&
      required === true &&
      completed === false
    ) {
      counts.set(`crm:${crmField}`, (counts.get(`crm:${crmField}`) ?? 0) + 1);
    }
  }

  const total = Array.from(counts.values()).reduce((sum, value) => sum + value, 0);

  if (total === 0) {
    return fallback;
  }

  return [
    ["Perguntas superficiais", "superficial"],
    ["Objeção de preço", "acolhimento_de_objecao"],
    ["Autoridade não validada", ["qualificacao_avancada", "crm:authority"]],
    ["Fechamento sem agenda", ["fechamento", "crm:nextStep", "crm:scheduledAt"]],
  ].map(([label, key]) => ({
    label: label as string,
    value: Math.round((sumCounts(counts, key) / total) * 100),
  }));
}

function sumCounts(counts: Map<string, number>, key: string | string[]) {
  if (Array.isArray(key)) {
    return key.reduce((sum, item) => sum + (counts.get(item) ?? 0), 0);
  }

  return counts.get(key) ?? 0;
}

function numberArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === "number")
    : [];
}

function startOfDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}
