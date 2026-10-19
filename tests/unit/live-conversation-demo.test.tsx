import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveConversationDemo } from "@/components/landing/live-conversation-demo";
import { LANDING_DEMOS } from "@/constants/landing";

let observerCallback: IntersectionObserverCallback;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.stubGlobal(
    "IntersectionObserver",
    vi.fn(function IntersectionObserverMock(callback) {
      observerCallback = callback;
      return { observe: vi.fn(), disconnect: vi.fn(), unobserve: vi.fn() };
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("live conversation demo", () => {
  it("advances only while visible and pauses by user control", () => {
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    expect(demo.dataset.stage).toBe("0");
    act(() =>
      observerCallback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
    act(() => vi.advanceTimersByTime(901));
    expect(demo.dataset.stage).toBe("1");
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar demonstração" }),
    );
    act(() => vi.advanceTimersByTime(2000));
    expect(demo.dataset.stage).toBe("1");
  });

  it("stays paused while outside the viewport", () => {
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    act(() =>
      observerCallback(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(demo.dataset.stage).toBe("0");
  });

  it("stays paused while the document is hidden", () => {
    let visibility: DocumentVisibilityState = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(
      () => visibility,
    );
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    act(() =>
      observerCallback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
    visibility = "hidden";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(5000));
    expect(demo.dataset.stage).toBe("0");
    visibility = "visible";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(901));
    expect(demo.dataset.stage).toBe("1");
  });

  it("shows a stable final state with reduced motion", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(<LiveConversationDemo />);
    await act(async () => undefined);
    const demo = screen.getByTestId("live-conversation-demo");
    expect(demo.dataset.stage).toBe(String(LANDING_DEMOS.qualification.messages.length - 1));
    act(() => vi.advanceTimersByTime(5000));
    expect(demo.dataset.stage).toBe(String(LANDING_DEMOS.qualification.messages.length - 1));
    expect(
      screen.getByRole("list", { name: "Transcrição da simulação" }),
    ).toBeTruthy();
  });
});
