import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { resolveEnvironment } from "../../../scripts/env-file.mjs";
import { resolveTestTarget } from "../../../scripts/test-target.mjs";

export type IsolatedFixture = {
  admin: SupabaseClient;
  userIds: string[];
  tenantIds: string[];
  email: string;
  password: string;
  manifestPath?: string;
};

export function testEnvironment(): Record<string, string> {
  return Object.fromEntries(Object.entries(resolveEnvironment()).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  ));
}

export async function createIsolatedFixture(): Promise<IsolatedFixture> {
  const env = testEnvironment();
  const target = resolveTestTarget(env);
  const fixture: IsolatedFixture = {
    admin: createClient(target.url, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
    userIds: [], tenantIds: [],
    manifestPath: resolve("test-results/fixtures", `${randomUUID()}.json`),
    email: `e2e-${randomUUID()}@example.invalid`,
    password: randomBytes(24).toString("hex"),
  };
  try {
    const created = await fixture.admin.auth.admin.createUser({
      email: fixture.email, password: fixture.password, email_confirm: true,
      user_metadata: { full_name: "Isolated E2E fixture" },
    });
    if (created.error) throw created.error;
    if (!created.data.user) throw new Error("Fixture user was not created.");
    fixture.userIds.push(created.data.user.id);
    persistFixtureManifest(fixture);
    const profile = await fixture.admin.from("users").select("tenant_id")
      .eq("id", created.data.user.id).single();
    if (profile.error) throw profile.error;
    if (!profile.data?.tenant_id) throw new Error("Fixture tenant was not created.");
    fixture.tenantIds.push(profile.data.tenant_id);
    persistFixtureManifest(fixture);
    return fixture;
  } catch (error) {
    await cleanupIsolatedFixture(fixture);
    throw error;
  }
}

export async function cleanupIsolatedFixture(fixture: IsolatedFixture) {
  const failures: unknown[] = [];
  for (const userId of fixture.userIds) {
    try {
      const profile = await fixture.admin.from("users").select("tenant_id")
        .eq("id", userId).maybeSingle();
      if (profile.error) throw profile.error;
      if (profile.data?.tenant_id && !fixture.tenantIds.includes(profile.data.tenant_id)) {
        fixture.tenantIds.push(profile.data.tenant_id);
        persistFixtureManifest(fixture);
      }
    } catch (error) { failures.push(error); }
    try {
      const deleted = await fixture.admin.auth.admin.deleteUser(userId);
      if (deleted.error && deleted.error.status !== 404) throw deleted.error;
    } catch (error) { failures.push(error); }
  }
  for (const tenantId of fixture.tenantIds) {
    try {
      const deleted = await fixture.admin.from("tenants").delete().eq("id", tenantId);
      if (deleted.error) throw deleted.error;
    } catch (error) { failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, "Isolated fixture cleanup failed.");
  if (fixture.manifestPath) rmSync(fixture.manifestPath, { force: true });
}

function persistFixtureManifest(fixture: IsolatedFixture) {
  if (!fixture.manifestPath) return;
  mkdirSync(dirname(fixture.manifestPath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${fixture.manifestPath}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify({ userIds: fixture.userIds, tenantIds: fixture.tenantIds }) + "\n", { mode: 0o600 });
  renameSync(temporaryPath, fixture.manifestPath);
}
