// @vitest-environment node
import { existsSync, readFileSync, rmSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createIsolatedFixture, cleanupIsolatedFixture } from "../e2e/support/fixtures";

const mocks = vi.hoisted(() => ({ environment: vi.fn(), createClient: vi.fn() }));
vi.mock("../../scripts/env-file.mjs", () => ({ resolveEnvironment: mocks.environment }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

beforeEach(() => mocks.environment.mockReturnValue({}));
afterEach(() => vi.clearAllMocks());

describe("isolated E2E fixture safety", () => {
  it("refuses to allocate a client or user without the explicit target opt-in", async () => {
    await expect(createIsolatedFixture()).rejects.toThrow();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("continues deleting allocated users and known tenants when a profile read fails", async () => {
    const deleteUser = vi.fn().mockResolvedValue({ error: null });
    const deleteTenant = vi.fn().mockResolvedValue({ error: null });
    const lookup = vi.fn().mockResolvedValue({ data: null, error: { message: "transport unavailable" } });
    const admin = {
      auth: { admin: { deleteUser } },
      from: vi.fn(() => ({
        select: () => ({ eq: () => ({ maybeSingle: lookup }) }),
        delete: () => ({ eq: deleteTenant }),
      })),
    };
    await expect(cleanupIsolatedFixture({
      admin: admin as unknown as SupabaseClient,
      userIds: ["allocated-user"], tenantIds: ["allocated-tenant"],
      email: "fixture@example.invalid", password: "synthetic-only",
    })).rejects.toThrow("Isolated fixture cleanup failed.");
    expect(deleteUser).toHaveBeenCalledExactlyOnceWith("allocated-user");
    expect(deleteTenant).toHaveBeenCalledExactlyOnceWith("id", "allocated-tenant");
  });

  it("records only created UUIDs and retains the recovery manifest until cleanup succeeds", async () => {
    const projectRef = "abcdefghijklmnopqrst";
    mocks.environment.mockReturnValue({
      E2E_ALLOW_MUTATIONS: "true", E2E_SUPABASE_PROJECT_REF: projectRef,
      E2E_SUPABASE_URL: `https://${projectRef}.supabase.co`,
      NEXT_PUBLIC_SUPABASE_URL: `https://${projectRef}.supabase.co`,
      SUPABASE_SERVICE_ROLE_KEY: "private-service-key",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "synthetic-public-key",
    });
    const userId = "11111111-1111-4111-8111-111111111111";
    const tenantId = "22222222-2222-4222-8222-222222222222";
    const deleteTenant = vi.fn().mockResolvedValue({ error: { message: "cleanup unavailable" } });
    const profile = vi.fn().mockResolvedValue({ data: { tenant_id: tenantId }, error: null });
    const admin = {
      auth: { admin: {
        createUser: vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null }),
        deleteUser: vi.fn().mockResolvedValue({ error: null }),
      } },
      from: vi.fn(() => ({
        select: () => ({ eq: () => ({ single: profile, maybeSingle: profile }) }),
        delete: () => ({ eq: deleteTenant }),
      })),
    };
    mocks.createClient.mockReturnValue(admin);
    const fixture = await createIsolatedFixture();
    const manifestPath = fixture.manifestPath!;
    try {
      const contents = readFileSync(manifestPath, "utf8");
      expect(JSON.parse(contents)).toEqual({ userIds: [userId], tenantIds: [tenantId] });
      for (const credential of [fixture.email, fixture.password, "private-service-key", "synthetic-public-key"])
        expect(contents).not.toContain(credential);
      await expect(cleanupIsolatedFixture(fixture)).rejects.toThrow("Isolated fixture cleanup failed.");
      expect(readFileSync(manifestPath, "utf8")).toBe(contents);
      deleteTenant.mockResolvedValue({ error: null });
      await cleanupIsolatedFixture(fixture);
      expect(existsSync(manifestPath)).toBe(false);
    } finally {
      rmSync(manifestPath, { force: true });
    }
  });

});
