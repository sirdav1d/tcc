import { authenticateWithPacing } from "./auth-rate-limit";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolveEnvironment } from "../../../scripts/env-file.mjs";
import { resolveTestTarget } from "../../../scripts/test-target.mjs";

type FixtureUser = { id: string; tenantId: string; email: string; password: string; client: SupabaseClient };
export type TestFixture = {
  runId: string;
  users: FixtureUser[];
  tenantIds: string[];
  userIds: string[];
  admin: SupabaseClient;
};
export function testEnvironment() {
  const values = resolveEnvironment();
  resolveTestTarget(values);
  return values;
}
function record(fixture: TestFixture) {
  mkdirSync("test-results/fixtures", { recursive: true, mode: 0o700 });
  writeFileSync(`test-results/fixtures/${fixture.runId}.json`, JSON.stringify({ runId: fixture.runId, userIds: fixture.userIds, tenantIds: fixture.tenantIds }), { mode: 0o600 });
}
export async function createIsolatedFixture(): Promise<TestFixture> {
  const env = testEnvironment();
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const fixture: TestFixture = { runId: randomUUID(), users: [], userIds: [], tenantIds: [], admin: createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, options) };
  record(fixture);
  try {
    for (let index = 0; index < 4; index++) await createFixtureUser(fixture, index, env);
    return fixture;
  } catch (error) {
    await cleanupIsolatedFixture(fixture);
    throw error;
  }
}
async function createFixtureUser(fixture: TestFixture, index: number, env: Record<string, string>) {
  const email = `a02-${fixture.runId}-${index}@example.com`;
  const password = `A02-${randomUUID()} #$\`"\\ aA1!`;
  const id = randomUUID();
  fixture.userIds.push(id);
  record(fixture);
  const { error } = await fixture.admin.auth.admin.createUser({ id, email, password, email_confirm: true });
  if (error) throw new Error("Could not create exclusive fixture user.");
  const createdTenantId = await registerUserTenant(fixture, id);
  const tenantId = index % 2 ? fixture.users[index - 1].tenantId : createdTenantId;
  if (index % 2) await moveSdr(fixture.admin, id, tenantId);
  const client = await authenticateFixture(env, { email, password });
  fixture.users.push({ id, tenantId, email, password, client });
  const config = await fixture.admin.from("tenant_config").update({ market: "Treinamento comercial B2B", average_ticket: 42000, ideal_customer_profile: "Gestores de equipes SDR B2B" }).eq("tenant_id", tenantId);
  if (config.error) throw new Error("Could not configure exclusive tenant.");
}
async function registerUserTenant(fixture: TestFixture, id: string) {
  const profile = await fixture.admin.from("users").select("tenant_id").eq("id", id).single();
  if (profile.error) throw new Error("Could not discover fixture tenant; keep manifest for recovery.");
  if (!fixture.tenantIds.includes(profile.data.tenant_id)) {
    fixture.tenantIds.push(profile.data.tenant_id);
    record(fixture);
  }
  return profile.data.tenant_id as string;
}
async function moveSdr(admin: SupabaseClient, id: string, tenantId: string) {
  const moved = await admin.from("users").update({ tenant_id: tenantId, role: "sdr" }).eq("id", id);
  if (moved.error) throw new Error("Could not configure fixture SDR.");
}
async function authenticateFixture(env: Record<string, string>, credentials: { email: string; password: string }) {
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await authenticateWithPacing(() => client.auth.signInWithPassword(credentials));
  if (login.error) throw new Error(`Exclusive fixture authentication failed (${login.error.code}; HTTP ${login.error.status}).`);
  return client;
}
export async function cleanupIsolatedFixture(fixture: TestFixture): Promise<void> {
  const failures: string[] = [];
  for (const user of fixture.users) {
    const result = await user.client.auth.signOut();
    if (result.error) failures.push("signout");
  }
  for (const id of fixture.userIds) await removeFixtureUser(fixture, id, failures);
  for (const id of fixture.tenantIds) {
    const result = await fixture.admin.from("tenants").delete().eq("id", id);
    if (result.error) failures.push("tenant cleanup");
  }
  if (failures.length) throw new Error(`Fixture cleanup failed (${failures.length}); retain manifest for recovery.`);
}

async function removeFixtureUser(fixture: TestFixture, id: string, failures: string[]) {
  // A failed setup may have created the trigger tenant before registration.
  const profile = await fixture.admin.from("users").select("tenant_id").eq("id", id).maybeSingle();
  if (profile.error) { failures.push("tenant discovery"); return; }
  if (profile.data && !fixture.tenantIds.includes(profile.data.tenant_id)) {
    fixture.tenantIds.push(profile.data.tenant_id);
    record(fixture);
  }
  const result = await fixture.admin.auth.admin.deleteUser(id);
  if (result.error && result.error.status !== 404) failures.push("user cleanup");
}
