import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const globals = readFileSync("src/app/globals.css", "utf8");

describe("brand motion", () => {
  it("defines the canonical motion tokens and state utilities", () => {
    expect(globals).toContain("--motion-fast: 200ms;");
    expect(globals).toContain("--motion-base: 250ms;");
    expect(globals).toContain("--motion-slow: 300ms;");
    expect(globals).toContain("--motion-blur: 8px;");
    expect(globals).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(globals).toContain(".brand-content-motion");
    expect(globals).toContain(".brand-overlay-motion");
    expect(globals).toContain(".brand-float-motion");
    expect(globals).toContain(".brand-panel-motion");
  });

  it("provides a reduced-motion alternative", () => {
    expect(globals).toContain("@media (prefers-reduced-motion: reduce)");
    expect(globals).toContain("transition-duration: 1ms !important");
    expect(globals).toContain("filter: none;");
  });
});
