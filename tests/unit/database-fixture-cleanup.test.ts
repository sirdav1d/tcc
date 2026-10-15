// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  run: null as null | (() => Promise<void>),
  failure: "response" as "response" | "rejection",
  resources: new Set<string>(),
}));

// Capture the real Playwright test body without launching its remote runner.
vi.mock("@playwright/test", async () => ({
  expect: (await import("vitest")).expect,
  test: (_name: string, body: () => Promise<void>) => { harness.run = body; },
}));

vi.mock("../e2e/support/fixtures", () => ({
  createIsolatedFixture: async () => {
    harness.resources.add("owned-user");
    harness.resources.add("owned-tenant");
    return {
      userIds: ["owned-user"],
      admin: { from: () => ({ select: () => ({ not: () => ({
        order: async () => {
          if (harness.failure === "rejection") throw new Error("Snapshot transport failed");
          return { data: null, error: { message: "Snapshot query failed" } };
        },
      }) }) }) },
    };
  },
  cleanupIsolatedFixture: async () => {
    harness.resources.delete("owned-user");
    harness.resources.delete("owned-tenant");
  },
}));

import "../e2e/database/fixtures.spec";

beforeEach(() => harness.resources.clear());

it.each(["response", "rejection"] as const)("removes allocated resources when the initial snapshot fails by %s", async (failure) => {
  harness.failure = failure;
  if (!harness.run) throw new Error("Database scenario was not registered");
  await expect(harness.run()).rejects.toThrow();
  expect(harness.resources).toEqual(new Set());
});
