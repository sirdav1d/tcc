import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEnvFile, upsertEnvValues } from "../../../scripts/env-file.mjs";
import { test, expect } from "@playwright/test";
import { createIsolatedFixture, cleanupIsolatedFixture } from "../support/fixtures";

test("exclusive fixtures authenticate concurrently, enforce tenant RLS and clean only their manifest", async () => {
  let externalData: unknown;
  const fixture = await createIsolatedFixture();
  try {
    const external = await fixture.admin.from("users").select("id,tenant_id,role,email").not("id", "in", `(${fixture.userIds.join(",")})`).order("id");
    expect(external.error).toBeNull();
    externalData = external.data;
    const [a, , b] = fixture.users;
    await verifyCredentialRoundTrip(a);
    const results = await Promise.allSettled([
      a.client.from("users").select("id,tenant_id"),
      b.client.from("users").select("id,tenant_id"),
    ]);
    for (const [index, result] of results.entries()) {
      expect(result.status).toBe("fulfilled");
      if (result.status !== "fulfilled") throw new Error("Authenticated request failed");
      expect(result.value.error).toBeNull();
      expect(result.value.data?.length).toBeGreaterThan(0);
      expect(result.value.data?.every((row) => row.tenant_id === [a, b][index].tenantId)).toBe(true);
    }
  } finally { await cleanupIsolatedFixture(fixture); }
  const remaining = await fixture.admin.from("users").select("id").in("id", fixture.userIds);
  expect(remaining.error).toBeNull();
  expect(remaining.data).toEqual([]);
  const tenants = await fixture.admin.from("tenants").select("id").in("id", fixture.tenantIds);
  expect(tenants.error).toBeNull();
  expect(tenants.data).toEqual([]);
  const after = await fixture.admin.from("users").select("id,tenant_id,role,email").order("id");
  expect(after.error).toBeNull();
  expect(after.data).toEqual(externalData);
});

async function verifyCredentialRoundTrip(user: Awaited<ReturnType<typeof createIsolatedFixture>>["users"][number]) {
  const directory = mkdtempSync(join(tmpdir(), "a02-auth-"));
  try {
    const path = join(directory, ".env");
    upsertEnvValues(path, { PASSWORD: user.password });
    const password = readEnvFile(path).values.get("PASSWORD")!;
    expect(password).toBe(user.password);
    const result = await user.client.auth.signInWithPassword({ email: user.email, password });
    expect(result.error).toBeNull();
    expect(result.data.user?.id).toBe(user.id);
  } finally { rmSync(directory, { recursive: true, force: true }); }
}
