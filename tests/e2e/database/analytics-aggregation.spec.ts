import { seedAnalyticsFixture } from "../support/analytics-fixture";
import { expect, test } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
let fixture: TestFixture;
test.describe("tenant analytics aggregation", () => {
  test.beforeAll(async () => { fixture = await createIsolatedFixture(); await seedAnalyticsFixture(fixture); });
  test.afterAll(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });
  test("aggregates over 500 events at independent grains with terminal timestamps and legacy coverage", async () => {
    const data = await snapshot(fixture.users[0]);
    expect(data).toMatchObject({ aiTokensUsed: 18030, bossWinRate: 50, averagePatienceRetention: 50,
      activeSdrs: 1, averageCostPerSession: null, ttfbP95Ms: 200,
      coverage: { legacySessions: 1, v2Sessions: 2, assessedV2Sessions: 2 },
      denominators: { patienceSamples: 3, bossAttempts: 2, usageAttempts: 602, unknownCostAttempts: 1 } });
    expect(data.gaps.find((gap: { code: string }) => gap.code === "n5.handoff-complete")).toMatchObject({ value: 50, numerator: 1, denominator: 2 });
    expect(data.patienceTrend).toHaveLength(31);
    expect(data.patienceTrend[0]).toEqual({ day: "2024-01-01", average: null, samples: 0 });
    expect(data.patienceTrend[14]).toEqual({ day: "2024-01-15", average: 50, samples: 3 });
    expect(data.progressBasis).toBe("current-journey-at-snapshot");
  });
  test("isolates tenants and rejects clients or an SDR claiming the admin contract", async () => {
    const other = await snapshot(fixture.users[2]);
    expect(other.aiTokensUsed).toBe(999);
    expect(other.coverage.assessedV2Sessions).toBe(0);
    const input = identity(fixture.users[0]);
    expect((await fixture.users[0].client.rpc("tenant_analytics_snapshot", input)).error).not.toBeNull();
    expect((await fixture.admin.rpc("tenant_analytics_snapshot", identity(fixture.users[1]))).error).not.toBeNull();
    expect((await fixture.admin.rpc("tenant_analytics_snapshot", { ...input, p_tenant_id: fixture.users[2].tenantId })).error).not.toBeNull();
  });
  test("normalizes an open historical interval and rejects an inverted interval", async () => {
    const data = await snapshot(fixture.users[0], null);
    expect(data.range.fromDate).toBe("2023-12-31");
    const invalid = await fixture.admin.rpc("tenant_analytics_snapshot", { ...identity(fixture.users[0]), p_from: "2025-01-01T03:00:00Z" });
    expect(invalid.error).not.toBeNull();
  });
  test("includes final-day microseconds and excludes the exact next-day boundary", async () => {
    const user = fixture.users[1];
    const inserted = await fixture.admin.from("ai_usage").insert({
      tenant_id: user.tenantId, user_id: user.id, provider: "synthetic", model: "last-microseconds",
      prompt_tokens: 7, completion_tokens: 0, estimated_cost_usd: 0,
      created_at: "2024-02-01T02:59:59.999500Z",
    });
    expect(inserted.error).toBeNull();
    const data = await snapshot(fixture.users[0]);
    // Fixture already has a 999-token row exactly at 03:00:00Z, which remains excluded.
    expect(data.aiTokensUsed).toBe(18037);
    expect(data.denominators.usageAttempts).toBe(603);
  });
});
function identity(user: TestFixture["users"][number]) {
  return { p_tenant_id: user.tenantId, p_user_id: user.id, p_from: "2024-01-01T03:00:00Z", p_to_exclusive: "2024-02-01T03:00:00Z" };
}
async function snapshot(user: TestFixture["users"][number], from: string | null = "2024-01-01T03:00:00Z") {
  const result = await fixture.admin.rpc("tenant_analytics_snapshot", { ...identity(user), p_from: from });
  expect(result.error).toBeNull();
  return result.data;
}
