import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { cleanupIsolatedFixture, createIsolatedFixture, type TestFixture } from "../support/fixtures";
import { seedAcademicExportFixture } from "../support/academic-export-fixture";
let fixture: TestFixture;
let seeded: Awaited<ReturnType<typeof seedAcademicExportFixture>>;
const exports = new Set<string>();
test.describe("academic export snapshot", () => {
  test.beforeAll(async () => { fixture = await createIsolatedFixture(); seeded = await seedAcademicExportFixture(fixture); });
  test.afterAll(async () => {
    if (!fixture) return;
    for (const id of exports) await fixture.admin.rpc("release_academic_export_snapshot", { ...identity(), p_export_id: id });
    await cleanupIsolatedFixture(fixture);
  });
  test("exports 2001 events and 2001 usages exactly once with immutable pages and token totals", async () => {
    const snapshot = await create();
    expect(snapshot.totals).toMatchObject({ telemetry: 2001, aiUsage: 2001, sessions: 2, tamResponses: 1, tokens: 6003 });
    const added = randomUUID();
    expect((await fixture.admin.from("telemetry_xapi").insert({ id: added, tenant_id: fixture.users[1].tenantId,
      user_id: fixture.users[1].id, created_at: "2024-01-15T12:00:00Z", xapi_statement: { actor: {}, verb: {}, object: {}, context: {} } })).error).toBeNull();
    expect((await fixture.admin.from("ai_usage").update({ prompt_tokens: 9 }).eq("id", seeded.usage[0].id)).error).toBeNull();
    const items = await pages(snapshot.exportId);
    const telemetry = items.filter(row => row.source === "telemetry");
    const usage = items.filter(row => row.source === "aiUsage");
    expect(JSON.stringify(telemetry)).not.toMatch(/PRIVATE|private@example/);
    expect(JSON.stringify(telemetry)).not.toContain(fixture.users[2].tenantId);
    expect(telemetry[0].data.xapi_statement).toMatchObject({ actor: { id: fixture.users[1].id },
      context: { extensions: { tenantId: fixture.users[1].tenantId, userId: fixture.users[1].id } },
      result: { extensions: { technique: "ação,\"aspas\"\nlinha", patience: 0, estimatedCostUsd: null, failureCodes: [] } } });
    expect(telemetry.map(row => row.data.id).sort()).toEqual(seeded.events.map(row => row.id).sort());
    expect(usage.map(row => row.data.id).sort()).toEqual(seeded.usage.map(row => row.id).sort());
    expect(new Set(items.map(row => row.ordinal)).size).toBe(snapshot.totals.rows);
    expect(usage.reduce((sum, row) => sum + Number(row.data.prompt_tokens) + Number(row.data.completion_tokens), 0)).toBe(6003);
    expect(usage.find(row => row.data.id === seeded.usage[0].id)?.data.estimated_cost_usd).toBeNull();
    expect(items.filter(row => row.source === "sessions").map(row => row.data.schema_version).sort()).toEqual([1, 2]);
    const fresh = await create();
    expect(fresh.totals).toMatchObject({ telemetry: 2002, tokens: 6010 });
    const read = await fixture.admin.rpc("read_academic_export_page", { ...identity(), p_export_id: snapshot.exportId, p_after_ordinal: 0, p_page_size: 1001 });
    expect(read.error).not.toBeNull();
  });
  test("rejects forged actors, client RPC calls and invalid cursors without leaking snapshot data", async () => {
    const snapshot = await create();
    const input = { ...identity(), p_export_id: snapshot.exportId, p_after_ordinal: 0, p_page_size: 500 };
    for (const changes of [{ p_user_id: fixture.users[1].id }, { p_tenant_id: fixture.users[2].tenantId },
      { p_user_id: fixture.users[2].id, p_tenant_id: fixture.users[2].tenantId }, { p_after_ordinal: -1 }, { p_after_ordinal: snapshot.totals.rows + 1 }, { p_export_id: randomUUID() }]) {
      const response = await fixture.admin.rpc("read_academic_export_page", { ...input, ...changes });
      expect(response.error?.message).toContain("Invalid academic export");
      expect(response.data).toBeNull();
    }
    expect((await fixture.users[0].client.rpc("read_academic_export_page", input)).error).not.toBeNull();
    expect((await fixture.users[0].client.rpc("create_academic_export_snapshot", { ...identity(), p_ttl_seconds: 3600 })).error).not.toBeNull();
    expect((await fixture.admin.rpc("create_academic_export_snapshot", { ...identity(), p_user_id: fixture.users[1].id, p_ttl_seconds: 3600 })).error).not.toBeNull();
    expect((await fixture.admin.rpc("release_academic_export_snapshot", { ...identity(), p_export_id: snapshot.exportId })).error).toBeNull();
    expect((await fixture.admin.rpc("read_academic_export_page", input)).error).not.toBeNull();
  });
  test("expires staging and cleans it on read without changing source rows", async () => {
    const short = await fixture.admin.rpc("create_academic_export_snapshot", { ...identity(), p_from: "2024-01-01T03:00:00Z", p_to_exclusive: "2024-02-01T03:00:00Z", p_ttl_seconds: 1 });
    expect(short.error).toBeNull();
    exports.add(short.data.exportId);
    await new Promise(resolve => setTimeout(resolve, 1200));
    const input = { ...identity(), p_export_id: short.data.exportId, p_after_ordinal: 0, p_page_size: 500 };
    expect((await fixture.admin.rpc("read_academic_export_page", input)).data).toBeNull();
    const again = await fixture.admin.rpc("read_academic_export_page", input);
    expect(again.error?.message).toContain("Invalid academic export");
    const fresh = await create();
    expect(fresh.totals.aiUsage).toBe(2001);
  });
});
function identity() { return { p_tenant_id: fixture.users[0].tenantId, p_user_id: fixture.users[0].id }; }
async function create() {
  const response = await fixture.admin.rpc("create_academic_export_snapshot", { ...identity(), p_from: "2024-01-01T03:00:00Z", p_to_exclusive: "2024-02-01T03:00:00Z", p_ttl_seconds: 3600 });
  expect(response.error).toBeNull();
  exports.add(response.data.exportId);
  return response.data;
}
async function pages(exportId: string) {
  const result: Array<{ ordinal: number; source: string; data: Record<string, unknown> }> = [];
  let cursor = 0;
  for (;;) {
    const response = await fixture.admin.rpc("read_academic_export_page", { ...identity(), p_export_id: exportId, p_after_ordinal: cursor, p_page_size: 500 });
    expect(response.error).toBeNull();
    expect(response.data.items.length).toBeLessThanOrEqual(500);
    result.push(...response.data.items);
    if (response.data.nextCursor === null) return result;
    cursor = response.data.nextCursor;
  }
}
