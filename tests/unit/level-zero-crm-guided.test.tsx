import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { isLevelZeroCrmValueValid } from "@/helpers/game/level-zero";
import { levelZeroEvidence } from "./support/level-zero";
import { logisticsExample } from "./support/level-zero-examples";

vi.mock("@/actions/onboarding", () => ({
  prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })),
}));
vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { create: () => Object.assign(vi.fn(), { reset: vi.fn() }) }),
}));

async function openCrm() {
  render(<LevelZeroWorkspace onComplete={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
  fireEvent.click(await screen.findByRole("button", { name: "Avançar" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));
  screen.getAllByTestId("disc-flip-card").forEach((card) => fireEvent.click(card));
  fireEvent.click(screen.getByRole("button", { name: /CRM/ }));
  fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));
}

function answer(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: /Próximo|Revisar registro/ }));
}

describe("guided CRM practice", () => {
  it.each([
    ["", false], ["   ", false], ["ab", false], ["abc", true],
    ["  abc  ", true], ["a".repeat(5000), true], ["a".repeat(5001), false],
  ])("validates the existing CRM length boundaries for case %#", (value, valid) => {
    expect(isLevelZeroCrmValueValid(value as string)).toBe(valid);
  });

  it("shows one editable answer at a time and preserves it when navigating back", async () => {
    await openCrm();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Próximo" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Próximo" })).toHaveProperty("disabled", true);
    answer(levelZeroEvidence.leadDraft.company);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading")));
    expect(screen.getByRole("textbox")).toHaveProperty("value", "");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: levelZeroEvidence.leadDraft.contactName } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("textbox")).toHaveProperty("value", levelZeroEvidence.leadDraft.company);
    fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByRole("textbox")).toHaveProperty("value", levelZeroEvidence.leadDraft.contactName);
  });

  it("keeps the generated evidence relevant to the active CRM field", async () => {
    await openCrm();
    const evidence = [
      [logisticsExample.company],
      [logisticsExample.contactName, logisticsExample.contactRole],
      [logisticsExample.contactName, logisticsExample.approverRole],
      [logisticsExample.pain, logisticsExample.impact],
      [],
      [logisticsExample.purchaseTrigger],
      [logisticsExample.contactName, logisticsExample.nextMeeting, logisticsExample.approverRole],
    ];
    for (const [index, value] of Object.values(levelZeroEvidence.leadDraft).entries()) {
      const excerpt = screen.getByTestId("crm-case-excerpt").textContent;
      for (const fact of evidence[index]) expect(excerpt).toContain(fact);
      if (index !== 3) expect(excerpt).not.toContain(logisticsExample.pain);
      if (index !== 6) expect(excerpt).not.toContain(logisticsExample.nextMeeting);
      answer(value);
    }
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("reviews the user's answers, supports editing and blocks continuation after clearing an answer", async () => {
    await openCrm();
    Object.values(levelZeroEvidence.leadDraft).forEach(answer);
    const review = screen.getByTestId("crm-review");
    for (const value of Object.values(levelZeroEvidence.leadDraft)) expect(review.textContent).toContain(value);
    fireEvent.click(within(review).getByRole("button", { name: /Editar empresa/i }));
    expect(screen.getByRole("textbox")).toHaveProperty("value", levelZeroEvidence.leadDraft.company);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Revisar registro" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("button", { name: "Continuar para metodologia" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: /Editar empresa/i }));
    answer("Empresa corrigida");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByTestId("crm-review").textContent).toContain("Empresa corrigida");
    expect(screen.getByTestId("crm-review").textContent).toContain(levelZeroEvidence.leadDraft.nextStep);
    fireEvent.click(screen.getByRole("button", { name: "Continuar para metodologia" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByTestId("crm-review").textContent).toContain("Empresa corrigida");
  });
});
