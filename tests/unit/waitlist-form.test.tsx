import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WaitlistForm } from "@/components/landing/waitlist-form";
import type { WaitlistActionState } from "@/types/waitlist";

const mocks = vi.hoisted(() => ({ joinWaitlistAction: vi.fn() }));

vi.mock("@/actions/waitlist", () => ({
  joinWaitlistAction: mocks.joinWaitlistAction,
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("waitlist form", () => {
  it("keeps the submitted email and restores focus after invalid input", async () => {
    mocks.joinWaitlistAction.mockResolvedValue({ status: "invalid" });
    render(<WaitlistForm />);

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "invalid" } });
    fireEvent.click(screen.getByRole("button"));

    await screen.findByRole("alert");
    expect(input).toHaveProperty("value", "invalid");
    await waitFor(() => expect(document.activeElement).toBe(input));
  });

  it("keeps the submitted email after a provider error", async () => {
    mocks.joinWaitlistAction.mockResolvedValue({ status: "error" });
    render(<WaitlistForm />);

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "person@example.com" } });
    fireEvent.click(screen.getByRole("button"));

    await screen.findByRole("alert");
    expect(input).toHaveProperty("value", "person@example.com");
  });

  it("disables submission while pending and resets after success", async () => {
    let resolveAction!: (state: WaitlistActionState) => void;
    mocks.joinWaitlistAction.mockImplementation(
      () =>
        new Promise<WaitlistActionState>((resolve) => {
          resolveAction = resolve;
        }),
    );
    render(<WaitlistForm />);

    const input = screen.getByRole("textbox");
    const button = screen.getByRole("button");
    fireEvent.change(input, { target: { value: "person@example.com" } });
    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveProperty("disabled", true));
    expect(button.getAttribute("aria-busy")).toBe("true");

    await act(async () => resolveAction({ status: "success" }));
    await screen.findByRole("status");
    await waitFor(() => expect(input).toHaveProperty("value", ""));
  });

  it("resets after each consecutive successful submission", async () => {
    const resolveActions: Array<(state: WaitlistActionState) => void> = [];
    mocks.joinWaitlistAction.mockImplementation(
      () =>
        new Promise<WaitlistActionState>((resolve) => {
          resolveActions.push(resolve);
        }),
    );
    render(<WaitlistForm />);

    const input = screen.getByRole("textbox");
    const button = screen.getByRole("button");
    const reset = vi.spyOn(input.closest("form")!, "reset");
    fireEvent.change(input, { target: { value: "first@example.com" } });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveProperty("disabled", true));
    await act(async () => resolveActions[0]({ status: "success" }));
    await waitFor(() => expect(input).toHaveProperty("value", ""));
    await waitFor(() => expect(reset).toHaveBeenCalledTimes(2));

    fireEvent.change(input, { target: { value: "second@example.com" } });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveProperty("disabled", true));
    await act(async () => resolveActions[1]({ status: "success" }));
    await waitFor(() => expect(input).toHaveProperty("value", ""));
    await waitFor(() => expect(reset).toHaveBeenCalledTimes(4));
  });
});
