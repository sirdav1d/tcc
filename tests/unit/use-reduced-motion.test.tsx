import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { SolutionAccordion } from "@/components/landing/solution-accordion";

function Preference() {
  const reduced = useReducedMotion();
  return <output aria-label="Reduced motion">{String(reduced)}</output>;
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("reduced motion preference", () => {
  it("shares one media subscription and updates all readers", () => {
    let matches = false;
    let onChange = () => {};
    const addEventListener = vi.fn((_event, listener) => { onChange = listener; });
    const removeEventListener = vi.fn();
    vi.stubGlobal("matchMedia", () => ({ get matches() { return matches; }, addEventListener, removeEventListener }));
    const { unmount } = render(<><Preference /><Preference /><Preference /></>);
    expect(addEventListener).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("status").map((output) => output.textContent)).toEqual(["false", "false", "false"]);
    matches = true;
    act(() => onChange());
    expect(screen.getAllByRole("status").map((output) => output.textContent)).toEqual(["true", "true", "true"]);
    unmount();
    expect(removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("hydrates the accordion without recoverable errors when the client prefers reduced motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const element = <SolutionAccordion items={[{ id: "preview", title: "Preview", description: "Detail" }]} panels={[<Preference key="preference" />]} />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    document.body.append(container);
    expect(container.querySelector("output")?.textContent).toBe("false");
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, "error");
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(container, element, { onRecoverableError }); });
    expect(container.querySelector("output")?.textContent).toBe("true");
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });
});
