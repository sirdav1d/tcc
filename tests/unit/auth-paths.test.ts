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

describe("resolveAuthDestination", () => {
  it.each([
    [null, "sdr", "/sdr"],
    [undefined, "admin", "/dashboard"],
    ["/dashboard", "sdr", "/sdr"],
    ["/contexto-da-empresa", "sdr", "/sdr"],
    ["/dashboard/configuracao", "admin", "/dashboard/configuracao"],
    ["/sdr?level=2#top", "admin", "/sdr?level=2#top"],
    ["/perfil", "sdr", "/perfil"],
    ["/sdr-evil", "sdr", "/sdr"],
    ["https://evil.example", "sdr", "/sdr"],
    ["/auth/reset-password?preview=1", "admin", "/dashboard"],
    ["/", "sdr", "/sdr"],
    ["dashboard", "admin", "/dashboard"],
    ["/sdr/%2e%2e/dashboard", "sdr", "/sdr"],
    ["/sdr%2f..%2fdashboard", "sdr", "/sdr"],
    ["/%61uth/callback", "sdr", "/sdr"],
  ] as const)("resolves %s for %s", async (next, role, expected) => {
    const { resolveAuthDestination } = await import("@/helpers/auth/paths");
    expect(resolveAuthDestination(next, role)).toBe(expected);
  });
});
