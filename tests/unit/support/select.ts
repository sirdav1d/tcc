import { expect } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";

export function openSelect(trigger: HTMLElement) {
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
}

export async function selectOption(trigger: HTMLElement, optionName: string) {
  await waitFor(() => expect(trigger.hasAttribute("disabled")).toBe(false));
  openSelect(trigger);
  const option = await screen.findByRole("option", { name: optionName });
  fireEvent.keyDown(option, { key: "Enter" });
}
