import { describe, expect, it } from "vitest";
import { buildLiveAnalyticsSnapshot } from "@/helpers/analytics/snapshot";
import type { AnalyticsSources } from "@/types/analytics";
import type { AnalyticsSnapshot } from "@/types/domain";

const range = {
  fromDate: "2026-01-01",
  toDateInclusive: "2026-01-01",
  from: "2026-01-01T03:00:00.000Z",
  toExclusive: "2026-01-02T03:00:00.000Z",
  label: "01/01/2026",
  query: "from=2026-01-01&to=2026-01-01",
};

function session(
  userId: string,
  phase: string,
  status: string,
  patienceCurrent: number,
  completedAt: string | null = "2026-01-01T12:00:00.000Z",
) {
  return {
    userId,
    levelId: 3,
    phase,
    status,
    patienceCurrent,
    completedAt,
    startedAt: "2026-01-01T11:00:00.000Z",
  };
}

describe("live analytics snapshot", () => {
  it("aggregates only eligible terminal sessions and billable AI usage", () => {
    const fallback: AnalyticsSnapshot = {
      activeSdrs: 99,
      averagePatienceRetention: 99,
      bossWinRate: 99,
      aiTokensUsed: 99,
      averageCostPerSession: 99,
      ttfbP95Ms: 99,
      gaps: [],
      patienceTrend: [],
      progressByLevel: [],
      coverage: { legacySessions: 7, v2Sessions: 8, assessedV2Sessions: 6 },
    };
    const sources: AnalyticsSources = {
      telemetry: [{
        id: "assessment-1",
        tenantId: "tenant-1",
        userId: "simulation-user",
        sessionId: "assessment-session",
        createdAt: "2026-01-01T12:00:00.000Z",
        xapiStatement: {
          verb: { id: "evaluated-turn" },
          result: {
            success: false,
            extensions: {
              turnId: "turn-1",
              levelId: 3,
              ruleVersion: "pedagogy-v2",
              applicableCriteria: ["n3.acknowledged"],
              failureCodes: ["missing:n3.acknowledged"],
              technique: "acolhimento_de_objecao",
              terminalOutcome: "lost",
            },
          },
        },
      }],
      aiUsage: [
        { sessionId: "session-1", provider: "groq", model: "m", promptTokens: 10, completionTokens: 5, estimatedCostUsd: 0.2, ttfbMs: 100 },
        { sessionId: "session-1", provider: "groq", model: "m", promptTokens: 2, completionTokens: 3, estimatedCostUsd: 0.1, ttfbMs: 300 },
        { sessionId: "session-2", provider: "groq", model: "m", promptTokens: 4, completionTokens: 6, estimatedCostUsd: 0.3, ttfbMs: 200 },
        { sessionId: null, provider: "groq", model: "learning", promptTokens: 7, completionTokens: 3, estimatedCostUsd: 0.9, ttfbMs: null },
        { sessionId: "marker", provider: "accounting-marker", model: "commit", promptTokens: 500, completionTokens: 500, estimatedCostUsd: 10, ttfbMs: 999 },
      ],
      sessions: [
        session("simulation-user", "simulation", "completed", 40),
        session("boss-winner", "boss", "completed", 80),
        session("boss-loser", "boss", "game_over", 20),
        session("warmup-user", "warmup", "completed", 1),
        session("active-user", "simulation", "active", 1, null),
      ],
      journeys: [
        { userId: "user-1", currentLevel: 2, completedLevels: [0, 1, 1, "2", 99] },
        { userId: "user-2", currentLevel: 3, completedLevels: [3, 10] },
        { userId: "user-3", currentLevel: 8, completedLevels: null },
      ],
    };

    const snapshot = buildLiveAnalyticsSnapshot(sources, fallback, range);

    expect(snapshot).toMatchObject({
      activeSdrs: 5,
      averagePatienceRetention: 47,
      bossWinRate: 50,
      aiTokensUsed: 40,
      averageCostPerSession: 0.3,
      ttfbP95Ms: 300,
      coverage: fallback.coverage,
      progressBasis: "current-journey-at-snapshot",
    });
    expect(snapshot.patienceTrend).toEqual([
      { day: "2026-01-01", average: 47, samples: 3 },
    ]);
    expect(snapshot.gaps.find((gap) => gap.code === "n3.acknowledged")).toEqual({
      code: "n3.acknowledged",
      label: "N3: Acolhimento",
      numerator: 1,
      denominator: 1,
      value: 100,
    });
    expect(snapshot.progressByLevel).toEqual([
      { level: "N0", completed: 1, inProgress: 0 },
      { level: "N1", completed: 1, inProgress: 0 },
      { level: "N2", completed: 0, inProgress: 1 },
      { level: "N3", completed: 1, inProgress: 0 },
      { level: "N4", completed: 0, inProgress: 0 },
      { level: "N5", completed: 0, inProgress: 0 },
    ]);
  });

  it("returns unavailable aggregates when there is no eligible evidence", () => {
    const snapshot = buildLiveAnalyticsSnapshot({
      telemetry: [],
      aiUsage: [],
      sessions: [session("warmup", "warmup", "active", 100, null)],
      journeys: [{ userId: "user", currentLevel: 0, completedLevels: "invalid" }],
    });

    expect(snapshot.averagePatienceRetention).toBeNull();
    expect(snapshot.bossWinRate).toBeNull();
    expect(snapshot.averageCostPerSession).toBeNull();
    expect(snapshot.ttfbP95Ms).toBeNull();
    expect(snapshot.patienceTrend).toEqual([]);
    expect(snapshot.progressByLevel[0]).toEqual({
      level: "N0",
      completed: 0,
      inProgress: 1,
    });
  });

  it("does not publish a cost average when one attributed row has unknown cost", () => {
    const snapshot = buildLiveAnalyticsSnapshot({
      telemetry: [],
      journeys: [],
      sessions: [],
      aiUsage: [
        { sessionId: "known", provider: "groq", model: "m", promptTokens: 1, completionTokens: 1, estimatedCostUsd: 0.1, ttfbMs: null },
        { sessionId: "unknown", provider: "groq", model: "m", promptTokens: 1, completionTokens: 1, estimatedCostUsd: null, ttfbMs: null },
      ],
    });

    expect(snapshot.averageCostPerSession).toBeNull();
  });
});
