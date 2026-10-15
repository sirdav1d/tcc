import { expect, test } from "@playwright/test";
import { createIsolatedFixture, cleanupIsolatedFixture } from "../support/fixtures";

test("isolates temporary users and removes only their owned resources", async () => {
  const fixture = await createIsolatedFixture();
  try {
    const snapshot = await fixture.admin.from("users").select("id, tenant_id, role")
      .not("id", "in", `(${fixture.userIds.join(",")})`).order("id");
    if (snapshot.error) throw snapshot.error;
    const owned = await fixture.admin.from("users").select("id, tenant_id, role")
      .in("id", fixture.userIds).order("id");
    if (owned.error) throw owned.error;
    expect(owned.data).toHaveLength(fixture.userIds.length);
    expect(owned.data?.every((user) => fixture.tenantIds.includes(user.tenant_id))).toBe(true);
    await cleanupIsolatedFixture(fixture);
    const remaining = await fixture.admin.from("users").select("id, tenant_id, role")
      .not("id", "in", `(${fixture.userIds.join(",")})`).order("id");
    if (remaining.error) throw remaining.error;
    expect(remaining.data).toEqual(snapshot.data);
    const removed = await fixture.admin.from("tenants").select("id").in("id", fixture.tenantIds);
    if (removed.error) throw removed.error;
    expect(removed.data).toEqual([]);
  } finally {
    await cleanupIsolatedFixture(fixture);
  }
});
