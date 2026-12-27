import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MeetingPrompt } from "@/components/simulation/meeting-prompt";
import { startsUpper } from "@/helpers/game/level-two-progress";
import { MEETING_SLOTS } from "./support/attempt";

const prompt = (overrides: Partial<Parameters<typeof MeetingPrompt>[0]> = {}) => <MeetingPrompt leadName="Renata Lima" slots={MEETING_SLOTS} disabled={false} onChoose={vi.fn()} {...overrides} />;
const group = () => screen.getByRole("group");

describe("choosing the time of the meeting", () => {
  it("offers the four times as buttons named by their time, inside a named group that takes the focus, and hands over the time as it came", () => {
    const onChoose = vi.fn();
    render(prompt({ onChoose }));
    expect(within(group()).getAllByRole("button").map((button) => button.textContent)).toEqual(MEETING_SLOTS.map(({ label }) => startsUpper(label)));
    expect(document.getElementById(group().getAttribute("aria-labelledby")!)!.textContent).toContain("Renata");
    expect(document.activeElement).toBe(group());
    fireEvent.click(screen.getByRole("button", { name: startsUpper(MEETING_SLOTS[2].label) }));
    expect(onChoose).toHaveBeenCalledWith(MEETING_SLOTS[2].label);
  });

  it("waits for the lead's answer and then takes the focus back, so another time can be chosen by the keyboard", () => {
    const { rerender } = render(prompt());
    screen.getByRole("button", { name: startsUpper(MEETING_SLOTS[0].label) }).focus();
    rerender(prompt({ disabled: true }));
    expect(within(group()).getAllByRole("button").every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    // Browsers drop the focus of a button that becomes disabled.
    (document.activeElement as HTMLElement).blur();
    rerender(prompt());
    expect(document.activeElement).toBe(group());
  });

  it("does not take the focus from a player who is typing somewhere else", () => {
    const field = <input aria-label="Outro campo" />;
    const { rerender } = render(field);
    screen.getByLabelText("Outro campo").focus();
    rerender(<>{field}{prompt()}</>);
    screen.getByLabelText("Outro campo").focus();
    rerender(<>{field}{prompt({ disabled: true })}</>);
    rerender(<>{field}{prompt()}</>);
    expect(document.activeElement).toBe(screen.getByLabelText("Outro campo"));
  });
});
