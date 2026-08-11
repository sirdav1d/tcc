import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "@/helpers/auth/paths";

describe("sanitizeNextPath", () => {
  it("preserves an internal dashboard path with its query and hash", () => {
    expect(sanitizeNextPath("/dashboard?tab=geral#topo")).toBe(
      "/dashboard?tab=geral#topo"
    );
  });

  it.each([
    "//evil.example/path",
    "/\\evil.example/path",
    "/auth/callback",
    "https://evil.example/path",
  ])("falls back for an unsafe next path: %s", (value) => {
    expect(sanitizeNextPath(value)).toBe("/dashboard");
  });

  it("falls back when the value is not a parseable URL", () => {
    expect(sanitizeNextPath("http://[")).toBe("/dashboard");
  });
});
