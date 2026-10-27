import { describe, expect, it } from "vitest";
import { OVERVIEW_DEMO_SELLERS } from "@/constants/overview";
import { buildOverview } from "@/helpers/analytics/overview";
import { createDemoOverview } from "@/helpers/analytics/overview-demo";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { getProfileAvatar } from "@/helpers/profile-avatar";

const range = parseAnalyticsDateRange({ from: "2026-06-01", to: "2026-06-14" });
const sellers = [
  { id: "ana", full_name: "Ana Martins", email: "ana@test.dev", user_journey: [{ current_level: 3 }] },
  { id: "lucas", full_name: null, email: "lucas@test.dev", user_journey: [] },
];
const turns = (sessionId: string, count: number) => Array.from({ length: count }, () => ({ session_id: sessionId }));
const session = (overrides = {}) => ({
  id: "attempt-1", user_id: "ana", level_id: 2, status: "completed", active_elapsed_ms: 200000,
  completed_at: "2026-06-02T12:00:00Z", ...overrides,
});

describe("manager overview", () => {
  it("counts each completed attempt once and excludes people outside the seller roster", () => {
    const result = buildOverview(sellers, [session(), session({ id: "attempt-2", status: "game_over" }), session({ id: "admin", user_id: "admin" })], range);
    expect(result.evaluatedAttempts).toBe(2);
    expect(result.wins).toBe(1);
    expect(result.winRate).toBe(50);
    expect(result.sellers[0]).toMatchObject({ id: "ana", currentLevel: 3, attempts: 2, winRate: 50 });
  });

  it("averages messages and active time only over won attempts", () => {
    const result = buildOverview(sellers, [
      session({ id: "won-short", active_elapsed_ms: 200000 }),
      session({ id: "won-long", active_elapsed_ms: 400000 }),
      session({ id: "lost", status: "game_over", active_elapsed_ms: 900000 }),
    ], range, [...turns("won-short", 3), ...turns("won-long", 5), ...turns("lost", 10)]);
    expect(result.averageMessagesToComplete).toBe(4);
    expect(result.averageActiveMsToComplete).toBe(300000);
  });

  it("returns null averages without won attempts", () => {
    const result = buildOverview(sellers, [session({ id: "lost", status: "game_over" })], range, turns("lost", 10));
    expect(result.evaluatedAttempts).toBe(1);
    expect(result.averageMessagesToComplete).toBeNull();
    expect(result.averageActiveMsToComplete).toBeNull();
    expect(result.sellers[0]).toMatchObject({ averageMessages: null, averageActiveMs: null });
  });

  it("summarizes messages and time per seller", () => {
    const result = buildOverview(sellers, [
      session({ id: "ana-1", active_elapsed_ms: 200000 }),
      session({ id: "ana-2", active_elapsed_ms: 400000 }),
      session({ id: "ana-lost", status: "game_over", active_elapsed_ms: 100000 }),
      session({ id: "lucas-1", user_id: "lucas", active_elapsed_ms: 60000 }),
      session({ id: "outsider", user_id: "admin", active_elapsed_ms: 999999 }),
    ], range, [...turns("ana-1", 3), ...turns("ana-2", 5), ...turns("ana-lost", 10), ...turns("lucas-1", 2), ...turns("outsider", 40)]);
    expect(result.sellers.find((seller) => seller.id === "ana")).toMatchObject({ averageMessages: 4, averageActiveMs: 300000 });
    expect(result.sellers.find((seller) => seller.id === "lucas")).toMatchObject({ averageMessages: 2, averageActiveMs: 60000 });
    expect(result.averageMessagesToComplete).toBe(3);
    expect(result.averageActiveMsToComplete).toBe(220000);
  });

  it("keeps won attempts without recorded turns out of the message average", () => {
    const result = buildOverview(sellers, [session({ id: "with-turns" }), session({ id: "without-turns", active_elapsed_ms: 400000 })], range, turns("with-turns", 6));
    expect(result.averageMessagesToComplete).toBe(6);
    expect(result.averageActiveMsToComplete).toBe(300000);
  });

  it("gives demonstration sellers the configured messages and time over their won attempts", () => {
    const demo = createDemoOverview(range);
    expect(demo.sellers.map((seller) => [seller.averageMessages, seller.averageActiveMs])).toEqual(OVERVIEW_DEMO_SELLERS.map((seller) => [seller.messages, seller.activeMs]));
    expect(demo.averageMessagesToComplete).toBeGreaterThan(0);
    expect(demo.averageActiveMsToComplete).toBeGreaterThan(0);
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
    expect(result.averageMessagesToComplete).toBeNull();
    expect(result.averageActiveMsToComplete).toBeNull();
    expect(result.sellers[1]).toMatchObject({ name: "lucas", currentLevel: 0, attempts: 0, averageMessages: null, averageActiveMs: null, winRate: null, lastTrainingAt: null });
  });

  it("shows the avatar each seller chose and leaves the others without one", () => {
    const team = [{ ...sellers[0], avatar_id: "ana-martins" }, { ...sellers[1], avatar_id: "unknown" }];
    const result = buildOverview(team, [], range);
    expect(result.sellers[0].avatar).toBe(getProfileAvatar("ana-martins")!.src);
    expect(result.sellers[1].avatar).toBeUndefined();
  });

  it("counts every seller at their current journey level, placing sellers without a journey at the first level", () => {
    const team = [...sellers, { id: "bia", full_name: "Bia", email: "bia@test.dev", user_journey: [{ current_level: 3 }] }];
    expect(buildOverview(team, [], range).journeyProgress).toEqual([
      { level: 0, sellers: 1 }, { level: 1, sellers: 0 }, { level: 2, sellers: 0 },
      { level: 3, sellers: 2 }, { level: 4, sellers: 0 }, { level: 5, sellers: 0 },
    ]);
  });
});
