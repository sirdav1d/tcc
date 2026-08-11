import { existsSync } from "node:fs";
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

  it("does not retain removed dead-code modules", () => {
    expect(existsSync("src/components/admin/operational-readiness-panel.tsx")).toBe(false);
    expect(existsSync("src/components/ai-elements/conversation.tsx")).toBe(false);
    expect(existsSync("src/lib/telemetry/store.ts")).toBe(false);
  });
});
