import { describe, expect, it } from "vitest";
import { buildOverview } from "@/helpers/analytics/overview";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";

const range = parseAnalyticsDateRange({ from: "2026-06-01", to: "2026-06-14" });
const sellers = [
  { id: "ana", full_name: "Ana Martins", email: "ana@test.dev", user_journey: [{ current_level: 3 }] },
  { id: "lucas", full_name: null, email: "lucas@test.dev", user_journey: [] },
];
const session = (overrides = {}) => ({
  id: "attempt-1", user_id: "ana", level_id: 2, status: "completed", patience_current: 80,
  completed_at: "2026-06-02T12:00:00Z", ...overrides,
});

describe("manager overview", () => {
  it("counts each completed attempt once and excludes people outside the seller roster", () => {
    const result = buildOverview(sellers, [session(), session({ id: "attempt-2", status: "game_over", patience_current: 20 }), session({ id: "admin", user_id: "admin" })], range);
    expect(result.evaluatedAttempts).toBe(2);
    expect(result.wins).toBe(1);
    expect(result.winRate).toBe(50);
    expect(result.averagePatienceRetention).toBe(50);
    expect(result.sellers[0]).toMatchObject({ id: "ana", currentLevel: 3, attempts: 2, winRate: 50, patience: 50 });
  });

  it("uses the Sao Paulo completion date and excludes unfinished or out-of-period attempts", () => {
    const result = buildOverview(sellers, [
      session({ completed_at: "2026-06-08T02:59:59Z" }),
      session({ id: "next-week", completed_at: "2026-06-08T03:00:00Z", status: "game_over" }),
      session({ id: "active", completed_at: null, status: "active" }),
      session({ id: "old", completed_at: "2026-06-01T02:59:59Z" }),
      session({ id: "after", completed_at: "2026-06-15T03:00:00Z" }),
    ], range);
    expect(result.evaluatedAttempts).toBe(2);
    expect(result.weeklyTraining).toMatchObject([{ wins: 1, losses: 0 }, { wins: 0, losses: 1 }]);
    expect(result.sellers[0].lastTrainingAt).toBe("2026-06-08T03:00:00Z");
  });

  it("keeps missing evidence distinct from zero and includes sellers who have not trained", () => {
    const result = buildOverview(sellers, [], range);
    expect(result.evaluatedAttempts).toBe(0);
    expect(result.winRate).toBeNull();
    expect(result.averagePatienceRetention).toBeNull();
    expect(result.sellers[1]).toMatchObject({ name: "lucas", currentLevel: 0, attempts: 0, patience: null, winRate: null, lastTrainingAt: null });
  });

  it("counts competency failures per seller attempt, excluding admin evidence and active-turn omissions", () => {
    const result = buildOverview(sellers, [session(), session({ id: "lost", status: "game_over" }), session({ id: "admin", user_id: "admin" })], range, [
      { session_id: "attempt-1", evaluation: { gameOver: false, failureCodes: ["missing:n2.cause-investigated"] } },
      { session_id: "lost", evaluation: { gameOver: false, failureCodes: ["violated:automatic-discount"] } },
      { session_id: "lost", evaluation: { gameOver: true, failureCodes: ["missing:n2.cause-investigated", "violated:automatic-discount"] } },
      { session_id: "admin", evaluation: { gameOver: true, failureCodes: ["missing:n2.cause-investigated"] } },
    ]);
    expect(result.gaps.find((gap) => gap.code === "n2.cause-investigated")).toMatchObject({ numerator: 1, denominator: 2, value: 50 });
    expect(result.gaps.find((gap) => gap.code === "automatic-discount")).toMatchObject({ numerator: 1, denominator: 2, value: 50 });
  });
});
