import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const globals = readFileSync("src/app/globals.css", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

describe("brand theme tokens", () => {
  it("defines the approved light ivory, navy and brass palette", () => {
    expect(globals).toContain("--background: oklch(0.9945 0.0017 67.8);");
    expect(globals).toContain("--foreground: oklch(0.1912 0.0637 261.76);");
    expect(globals).toContain("--primary: oklch(0.2338 0.0609 259.52);");
    expect(globals).toContain("--brass: oklch(0.6103 0.0974 69.24);");
    expect(globals).toContain("--success: oklch(0.4947 0.0715 173.27);");
    expect(globals).not.toContain(":root,\n.dark");
    expect(layout).not.toContain('className="dark');
  });

  it("removes the old dark palette defaults", () => {
    expect(globals).not.toContain("--background: oklch(0.141 0.005 285.823);");
    expect(globals).not.toContain("--primary: oklch(0.704 0.14 182.503);");
    expect(globals).not.toContain("--accent: oklch(0.828 0.189 84.429);");
  });
});
