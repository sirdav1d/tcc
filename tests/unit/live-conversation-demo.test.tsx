import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveConversationDemo } from "@/components/landing/live-conversation-demo";
import { DEMO_MESSAGE_INTERVAL_MS, DEMO_TYPING_SPEED_MS, LANDING_DEMOS } from "@/constants/landing";

let observerCallback: IntersectionObserverCallback;

function finishMessage(index: number) {
  const length = Array.from(LANDING_DEMOS.qualification.messages[index].text).length;
  for (let step = 0; step < length; step++) {
    act(() => vi.advanceTimersByTime(DEMO_TYPING_SPEED_MS));
  }
}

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
  it("keeps its visual composer disabled and outside the focus order", () => {
    const { container } = render(<LiveConversationDemo />);
    const input = container.querySelector("input");
    const send = container.querySelector<HTMLButtonElement>("button[aria-label='Enviar resposta demonstrativa']");
    expect(input).not.toBeNull();
    expect(input?.disabled).toBe(true);
    expect(input?.tabIndex).toBe(-1);
    expect(send?.disabled).toBe(true);
    expect(input?.closest("[inert]")).not.toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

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
    act(() => vi.advanceTimersByTime(DEMO_TYPING_SPEED_MS));
    expect(demo.dataset.stage).toBe("0");
    finishMessage(0);
    act(() => vi.advanceTimersByTime(DEMO_MESSAGE_INTERVAL_MS));
    expect(demo.dataset.stage).toBe("1");
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar demonstração" }),
    );
    const pausedContent = demo.textContent;
    act(() => vi.advanceTimersByTime(2000));
    expect(demo.dataset.stage).toBe("1");
    expect(demo.textContent).toBe(pausedContent);
    fireEvent.click(screen.getByRole("button", { name: "Reproduzir demonstração" }));
    finishMessage(1);
    act(() => vi.advanceTimersByTime(DEMO_MESSAGE_INTERVAL_MS));
    expect(demo.dataset.stage).toBe("2");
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
    finishMessage(0);
    act(() => vi.advanceTimersByTime(DEMO_MESSAGE_INTERVAL_MS));
    expect(demo.dataset.stage).toBe("1");
  });

  it("restarts typing from the first message after the final message completes", () => {
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    act(() => observerCallback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    for (let index = 0; index < LANDING_DEMOS.qualification.messages.length; index++) {
      finishMessage(index);
      act(() => vi.advanceTimersByTime(DEMO_MESSAGE_INTERVAL_MS));
    }
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar demonstração" }));
    expect(demo.dataset.stage).toBe("0");
    act(() => vi.advanceTimersByTime(DEMO_MESSAGE_INTERVAL_MS));
    expect(demo.dataset.stage).toBe("0");
    expect(screen.getByRole("button", { name: "Pausar demonstração" })).toBeTruthy();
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
