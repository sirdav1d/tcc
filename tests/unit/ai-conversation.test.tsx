import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";

let originalScrollTo: PropertyDescriptor | undefined;

beforeEach(() => {
  originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 600, height: 600, left: 0, right: 100, width: 100, x: 0, y: 0, toJSON() {} });
  vi.stubGlobal("scrollTo", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: function ({ top }: ScrollToOptions) { this.scrollTop = top; } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", originalScrollTo);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
});

function Thread() {
  return <Conversation initial="instant" resize="instant" aria-label="Thread">
    <ConversationContent><p>Earlier message</p><p>Latest message</p></ConversationContent>
    <ConversationScrollButton />
  </Conversation>;
}

describe("AI conversation compatibility", () => {
  it("exposes one named log and keeps message content available", () => {
    render(<Thread />);
    expect(screen.getAllByRole("log")).toHaveLength(1);
    expect(screen.getByRole("log", { name: "Thread" }).textContent).toContain("Earlier message");
  });

  it("returns to recent messages after the reader scrolls up", async () => {
    render(<Thread />);
    const viewport = screen.getByRole("region", { name: "Mensagens" });
    await act(async () => undefined);
    fireEvent.wheel(viewport, { deltaY: -100 });
    viewport.scrollTop = 0;
    fireEvent.scroll(viewport);
    const button = screen.getByRole("button", { name: "Ver mensagens mais recentes" });
    await waitFor(() => expect(button.tabIndex).not.toBe(-1));
    fireEvent.click(button);
    expect(viewport.scrollTop).toBe(500);
  });
});
