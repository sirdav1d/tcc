import { describe, expect, it } from "vitest";
import { resolveTestTarget } from "../../scripts/test-target.mjs";

const current = "https://kdczrbrhykrsusohxbbo.supabase.co";
const valid = {
  NEXT_PUBLIC_SUPABASE_URL: current,
  E2E_SUPABASE_URL: current,
  E2E_SUPABASE_PROJECT_REF: "kdczrbrhykrsusohxbbo",
  E2E_ALLOW_MUTATIONS: "true",
  SUPABASE_SERVICE_ROLE_KEY: "server",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "public",
};

describe("test target", () => {
  it("accepts only the explicitly authorized current project", () => {
    expect(resolveTestTarget(valid)).toEqual({ projectRef: "kdczrbrhykrsusohxbbo", url: current });
  });

  it.each([
    {},
    { ...valid, E2E_ALLOW_MUTATIONS: "false" },
    { ...valid, E2E_SUPABASE_PROJECT_REF: "other" },
    { ...valid, E2E_SUPABASE_URL: "https://other.supabase.co" },
    { LOCAL_TEST_ADMIN_EMAIL: "existing@example.com" },
    { ...valid, SUPABASE_SERVICE_ROLE_KEY: "" },
    { ...valid, E2E_SUPABASE_SERVICE_ROLE_KEY: "other-project" },
    { ...valid, E2E_SUPABASE_PUBLISHABLE_KEY: "other-project" },
  ])("rejects incomplete or conflicting target before network", (values) => {
    expect(() => resolveTestTarget(values)).toThrow();
  });
});

it("rejects a project ref containing URL syntax even when both URLs match", () => {
  const projectRef = "user@attacker";
  const url = `https://${projectRef}.supabase.co`;
  expect(() => resolveTestTarget({ ...valid, E2E_SUPABASE_PROJECT_REF: projectRef, E2E_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_URL: url })).toThrow();
});
