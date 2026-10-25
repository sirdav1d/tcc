import { fireEvent, screen } from "@testing-library/react";

export async function openSimulationActions() {
  const trigger = screen.getByRole("button", { name: "Ações da conversa" });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  await screen.findByRole("menu");
  return trigger;
}

export async function selectSimulationAction(name: string) {
  const trigger = await openSimulationActions();
  fireEvent.click(screen.getByRole("menuitem", { name }));
  return trigger;
}
