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
    [null, "sdr", "/simulador"],
    [undefined, "admin", "/dashboard"],
    ["/dashboard", "sdr", "/simulador"],
    ["/contexto-da-empresa", "sdr", "/simulador"],
    ["/dashboard/configuracao", "admin", "/dashboard/configuracao"],
    ["/simulador?level=2#top", "admin", "/simulador?level=2#top"],
    ["/perfil", "sdr", "/perfil"],
    ["/simulador-evil", "sdr", "/simulador"],
    ["https://evil.example", "sdr", "/simulador"],
    ["/auth/reset-password?preview=1", "admin", "/dashboard"],
    ["/", "sdr", "/simulador"],
    ["dashboard", "admin", "/dashboard"],
    ["/simulador/%2e%2e/dashboard", "sdr", "/simulador"],
    ["/simulador%2f..%2fdashboard", "sdr", "/simulador"],
    ["/%61uth/callback", "sdr", "/simulador"],
  ] as const)("resolves %s for %s", async (next, role, expected) => {
    const { resolveAuthDestination } = await import("@/helpers/auth/paths");
    expect(resolveAuthDestination(next, role)).toBe(expected);
  });
});
