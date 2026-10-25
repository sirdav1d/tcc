import { existsSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BossCountdown } from "@/components/simulation/boss-countdown";

describe("brand status UI", () => {
  it.each([
    { remainingMs: 480_000, expectedTime: "08:00" },
    { remainingMs: 61_000, expectedTime: "01:01" },
    { remainingMs: 59_001, expectedTime: "01:00" },
    { remainingMs: 1, expectedTime: "00:01" },
    { remainingMs: 0, expectedTime: "00:00" },
  ])("exposes the remaining time as mm:ss through an accessible timer", ({ remainingMs, expectedTime }) => {
    render(<BossCountdown remainingMs={remainingMs} />);

    expect(screen.getByRole("timer").textContent).toBe(expectedTime);
  });

  it("does not retain removed dead-code modules", () => {
    expect(existsSync("src/components/admin/operational-readiness-panel.tsx")).toBe(false);
    expect(existsSync("src/lib/telemetry/store.ts")).toBe(false);
  });
});
