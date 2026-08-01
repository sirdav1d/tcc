import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const globals = readFileSync("src/app/globals.css", "utf8");

describe("brand theme tokens", () => {
  it("defines a dark-only Tailwind token palette", () => {
    expect(globals).toContain("--color-warning: var(--warning);");
    expect(globals).toContain("--color-warning-foreground: var(--warning-foreground);");
    expect(globals).toContain(":root,\n.dark {");
    expect(globals).toContain("--background: oklch(0.141 0.005 285.823);");
    expect(globals).toContain("--primary: oklch(0.704 0.14 182.503);");
    expect(globals).toContain("--secondary: oklch(0.274 0.006 286.033);");
    expect(globals).toContain("--accent: oklch(0.828 0.189 84.429);");
    expect(globals).toContain("--warning: oklch(0.852 0.199 91.936);");
  });

  it("does not keep the old purple or orange chart defaults", () => {
    expect(globals).not.toContain("--chart-3: oklch(0.55 0.14 275);");
    expect(globals).not.toContain("--chart-4: oklch(0.63 0.16 35);");
    expect(globals).not.toContain("--sidebar-primary: oklch(0.488 0.243 264.376);");
  });
});
