import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vitest";
import { levelZeroEvidence } from "./level-zero";

export function createConfettiMock() {
  return { default: Object.assign(vi.fn(), { create: () => Object.assign(vi.fn(), { reset: vi.fn() }) }) };
}

export async function advanceToLevelZeroCrmForm() {
  fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
  await screen.findByRole("button", { name: "Ver perfis DiSC" });
  fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));
  screen.getAllByTestId("disc-flip-card").forEach((card) => fireEvent.click(card));
  fireEvent.click(screen.getByRole("button", { name: "Aprender sobre BANT" }));
  screen.getAllByTestId("methodology-flip-card").forEach((card) => fireEvent.click(card));
  fireEvent.click(screen.getByRole("button", { name: /CRM/ }));
  fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
  await screen.findByRole("textbox", { name: "Empresa" });
}

export function solveLevelZeroPractice() {
  const answers = Object.values(levelZeroEvidence.answers);
  for (const [index, answer] of answers.entries()) {
    fireEvent.change(screen.getByRole("combobox"), { target: { value: answer } });
    fireEvent.click(screen.getByRole("button", { name: "Conferir resposta" }));
    if (index < answers.length - 1) fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
  }
}
