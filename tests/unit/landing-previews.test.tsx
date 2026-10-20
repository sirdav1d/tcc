import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MockFrame } from "@/components/landing/mock-frame";
import { MethodSections } from "@/components/landing/method-sections";

afterEach(cleanup);

describe("landing preview accessibility", () => {
  it("exposes the supplied panel title as a heading", () => {
    render(<MockFrame title="Example panel"><p>Panel content</p></MockFrame>);
    expect(screen.getByRole("heading", { name: "Example panel", level: 3 })).toBeTruthy();
  });

  it("exposes every team criterion as a named progressbar with its score", () => {
    render(<MethodSections />);
    const progressbars = screen.getAllByRole("progressbar");
    expect(progressbars).toHaveLength(4);
    expect(progressbars.map((bar) => bar.getAttribute("aria-valuenow"))).toEqual(["92", "83", "96", "88"]);
    for (const bar of progressbars) {
      expect(bar.getAttribute("aria-label")?.trim()).toBeTruthy();
    }
    expect(new Set(progressbars.map((bar) => bar.getAttribute("aria-label"))).size).toBe(4);
  });
});
