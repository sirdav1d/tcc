import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createIsolatedFixture, cleanupIsolatedFixture, type TestFixture } from "./support/fixtures";
import { signInAsLocalAdmin } from "./support/authenticated";
import { completeTriageWarmup } from "./support/warmup";

let fixture: TestFixture;
test.beforeEach(async () => { fixture = await createIsolatedFixture(); });
test.afterEach(async () => { if (fixture) await cleanupIsolatedFixture(fixture); });
const adminPaths = ["/api/admin/analytics", "/api/admin/readiness", "/api/admin/exports/academic?format=json&period=7d"];

test("anonymous HTTP cannot render the private boundary or read admin APIs", async ({ request }) => {
  for (const path of ["/dashboard", "/sdr", "/perfil", "/contexto-da-empresa"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toContain("/auth");
  }
  for (const path of adminPaths) expect((await request.get(path)).status()).toBe(401);
});

for (const [role, index, status] of [["sdr", 1, 403], ["admin", 0, 200]] as const) {
  test(`${role} receives server authorization on direct admin HTTP requests`, async ({ page }) => {
    await signInAsLocalAdmin(page, fixture.users[index]);
    const response = await page.request.get("/dashboard", { maxRedirects: 0 });
    if (role === "sdr") {
      // Next can emit the redirect inside a streamed 200 shell.
      expect([200, 307]).toContain(response.status());
      await page.goto("/dashboard");
      await expect(page).toHaveURL(/\/sdr\?error=forbidden$/);
      await expect(page.getByRole("heading", { name: "Learning analytics" })).toHaveCount(0);
    } else expect(response.status()).toBe(200);
    await page.goto("/contexto-da-empresa");
    if (role === "sdr") await expect(page).toHaveURL(/\/sdr\?error=forbidden$/);
    else await expect(page.getByRole("textbox", { name: "Sua resposta" })).toBeVisible();
    for (const path of adminPaths) expect((await page.request.get(path)).status()).toBe(status);
    await page.goto("/perfil");
    await expect(page.getByRole("form", { name: "Dados pessoais" })).toBeVisible();
  });
}

test("zero personal AI quota preserves profile navigation, briefing and deterministic warmup", async ({ page }) => {
  const user = fixture.users[1];
  const setup = await fixture.admin.from("user_journey").upsert({ tenant_id: user.tenantId, user_id: user.id, current_level: 1, phase: "briefing", completed_levels: [0] }, { onConflict: "tenant_id,user_id" });
  expect(setup.error).toBeNull();
  const limit = await fixture.admin.rpc("update_personal_ai_limit", { p_tenant_id: user.tenantId, p_user_id: user.id, p_limit: 0 });
  expect(limit.error).toBeNull();
  await signInAsLocalAdmin(page, user);
  await page.goto("/perfil");
  await expect(page.getByRole("form", { name: "Dados pessoais" })).toBeVisible();
  await page.goto("/sdr");
  await expect(page.getByRole("region", { name: "Briefing do nível" })).toBeVisible();
  await page.getByRole("button", { name: "Ir para Aquecimento" }).click();
  await completeTriageWarmup(page);
  await page.getByRole("button", { name: "Ir para Simulação" }).click();
  await page.getByRole("button", { name: "Iniciar simulação", exact: true }).click();
  await expect(page.getByLabel("Mensagem ao lead")).toBeEnabled();
  const session = await fixture.admin.from("simulation_sessions").select("id,state_version").eq("user_id", user.id).single();
  expect(session.error).toBeNull();
  const response = await page.request.post("/api/simulations/message", { data: { sessionId: session.data!.id, requestId: randomUUID(), expectedStateVersion: session.data!.state_version, message: "Vocês vendem para empresas ou pessoas físicas?" } });
  expect(response.status()).toBe(429);
  for (const table of ["simulation_turns", "ai_usage", "telemetry_xapi"]) {
    const rows = await fixture.admin.from(table).select("id").eq("user_id", user.id);
    expect(rows.error).toBeNull();
    expect(rows.data).toHaveLength(0);
  }
  await page.reload();
  await expect(page.getByLabel("Mensagem ao lead")).toBeVisible();
});
