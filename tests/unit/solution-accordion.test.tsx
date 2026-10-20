import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SolutionAccordion } from "@/components/landing/solution-accordion";

const items = [
  { id: "first", title: "First option", description: "First detail" },
  { id: "second", title: "Second option", description: "Second detail" },
];
const panels = [<p key="first">First preview</p>, <p key="second">Second preview</p>];
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("solution accordion", () => {
  it("makes the outgoing preview inert and waits before exposing the next preview", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<SolutionAccordion items={items} panels={[
      <button key="first" type="button">First preview action</button>,
      <button key="second" type="button">Second preview action</button>,
    ]} />);
    const outgoing = screen.getByRole("button", { name: "First preview action" });
    const nextTrigger = screen.getByRole("button", { name: /Second\s+option/ });
    nextTrigger.focus();
    fireEvent.click(nextTrigger);
    expect(screen.queryByRole("button", { name: "Second preview action" })).toBeNull();
    expect(outgoing.closest("[inert]")).not.toBeNull();
    expect(outgoing.closest('[aria-hidden="true"]')).not.toBeNull();
    await screen.findByRole("button", { name: "Second preview action" });
    expect(outgoing.isConnected).toBe(false);
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("region").getAttribute("aria-labelledby")).toBe(nextTrigger.id);
    expect(document.activeElement).toBe(nextTrigger);
  });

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
