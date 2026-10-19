import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SolutionAccordion } from "@/components/landing/solution-accordion";

const items = [
  { id: "first", title: "First option", description: "First detail" },
  { id: "second", title: "Second option", description: "Second detail" },
];
const panels = [<p key="first">First preview</p>, <p key="second">Second preview</p>];
afterEach(cleanup);

describe("solution accordion", () => {
  it("keeps one expanded control and its matching preview visible", () => {
    render(<SolutionAccordion items={items} panels={panels} />);
    const triggers = screen.getAllByRole("button");
    expect(triggers.map((button) => button.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("region").getAttribute("aria-labelledby")).toBe(triggers[0].id);
    const description = document.getElementById(triggers[0].getAttribute("aria-controls")!);
    expect(description?.getAttribute("aria-labelledby")).toBe(triggers[0].id);
    triggers[1].focus();
    fireEvent.click(triggers[1]);
    expect(triggers.map((button) => button.getAttribute("aria-expanded"))).toEqual(["false", "true"]);
    expect(screen.getByRole("region").getAttribute("aria-labelledby")).toBe(triggers[1].id);
    expect(screen.queryByText("First preview")).toBeNull();
    expect(screen.getByText("Second preview")).toBeTruthy();
    expect(document.activeElement).toBe(triggers[1]);
  });

  it("supports keyboard navigation without unexpectedly changing selection", () => {
    render(<SolutionAccordion items={items} panels={panels} />);
    const triggers = screen.getAllByRole("button");
    triggers[0].focus();
    fireEvent.keyDown(triggers[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(triggers[1]);
    expect(triggers[0].getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(triggers[1], { key: "Home" });
    expect(document.activeElement).toBe(triggers[0]);
    fireEvent.keyDown(triggers[0], { key: "End" });
    expect(document.activeElement).toBe(triggers[1]);
  });
});
