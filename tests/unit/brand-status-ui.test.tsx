import { existsSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PatienceBar } from "@/components/simulation/patience-bar";

describe("brand status UI", () => {
  it.each([
    { value: 40, expectedValue: "40" },
    { value: -1, expectedValue: "0" },
    { value: 101, expectedValue: "100" },
  ])("exposes bounded patience through an accessible progress bar", ({ value, expectedValue }) => {
    render(<PatienceBar value={value} />);

    const progress = screen.getByRole("progressbar");

    expect(progress.getAttribute("aria-valuemin")).toBe("0");
    expect(progress.getAttribute("aria-valuemax")).toBe("100");
    expect(progress.getAttribute("aria-valuenow")).toBe(expectedValue);
  });

  it("does not retain removed dead-code modules", () => {
    expect(existsSync("src/components/admin/operational-readiness-panel.tsx")).toBe(false);
    expect(existsSync("src/lib/telemetry/store.ts")).toBe(false);
  });
});
