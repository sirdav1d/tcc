import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PatienceBar } from "@/components/simulation/patience-bar";

describe("brand status UI", () => {
  it("uses yellow warning for patience alert state", () => {
    render(<PatienceBar value={45} />);

    const fill = screen.getByRole("progressbar").querySelector("div");

    expect(screen.getByText("Alerta")).toBeTruthy();
    expect(fill?.className).toContain("bg-warning");
  });

  it("uses yellow classes for operational warning status", () => {
    const source = readFileSync(
      "src/components/admin/operational-readiness-panel.tsx",
      "utf8"
    );

    expect(source).toContain("border-yellow-500/25 bg-yellow-500/10 text-yellow-300");
    expect(source).toContain("text-yellow-300");
    expect(source).not.toContain("amber-");
  });
});
