import { existsSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PatienceBar } from "@/components/simulation/patience-bar";

describe("brand status UI", () => {
  it("exposes patience through an accessible progress value", () => {
    render(<PatienceBar value={45} />);

    const progress = screen.getByRole("progressbar");
    expect(progress.getAttribute("aria-valuenow")).toBe("45");
    expect(progress.getAttribute("aria-valuemin")).toBe("0");
    expect(progress.getAttribute("aria-valuemax")).toBe("100");
  });

  it("does not retain removed dead-code modules", () => {
    expect(existsSync("src/components/admin/operational-readiness-panel.tsx")).toBe(false);
    expect(existsSync("src/components/ai-elements/conversation.tsx")).toBe(false);
    expect(existsSync("src/lib/telemetry/store.ts")).toBe(false);
  });
});
