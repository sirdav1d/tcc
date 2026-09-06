import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { levelZeroEvidence } from "./support/level-zero";
import { logisticsExample } from "./support/level-zero-examples";

vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })) }));

vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { create: () => Object.assign(vi.fn(), { reset: vi.fn() }) }),
}));

describe("LevelZeroWorkspace onboarding", () => {
  it("requires CRM practice and corrected answers before offering level one", async () => {
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar meu treino" }));
    await screen.findByRole("button", { name: "Avançar" });
    fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));

    const crmButton = screen.getByRole("button", { name: /CRM/ });
    expect(crmButton).toHaveProperty("disabled", true);
    const firstCard = screen.getByRole("button", { name: "DiSC D" });
    fireEvent.click(firstCard);
    expect(firstCard.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(firstCard);
    expect(firstCard.getAttribute("aria-pressed")).toBe("false");
    for (const card of screen.getAllByTestId("disc-flip-card").slice(1)) fireEvent.click(card);
    expect(crmButton).toHaveProperty("disabled", false);
    fireEvent.click(crmButton);
    fireEvent.click(screen.getByRole("button", { name: "Ver formulário de lead" }));

    expect(screen.getByRole("button", { name: "Próximo" })).toHaveProperty("disabled", true);
    const values = Object.values(levelZeroEvidence.leadDraft);
    for (const value of values) {
      fireEvent.change(screen.getByRole("textbox"), { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: /Próximo|Revisar registro/ }));
    }
    const methodologyButton = screen.getByRole("button", { name: "Continuar para metodologia" });
    expect(methodologyButton).toHaveProperty("disabled", false);
    fireEvent.click(methodologyButton);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByTestId("crm-review").textContent).toContain("Acme B2B");
    fireEvent.click(screen.getByRole("button", { name: "Continuar para metodologia" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver mais" }));

    const practiceButton = screen.getByRole("button", { name: "Praticar BANT" });
    expect(practiceButton).toHaveProperty("disabled", true);
    screen.getAllByTestId("methodology-flip-card").forEach((card) => fireEvent.click(card));
    fireEvent.click(practiceButton);

    const finish = screen.getByRole("button", { name: "Concluir" });
    expect(finish).toHaveProperty("disabled", true);
    const questions = screen.getAllByRole("combobox");
    Object.values(levelZeroEvidence.answers).forEach((answer, i) => {
      fireEvent.change(questions[i], { target: { value: i === 0 ? "authority" : answer } });
    });
    fireEvent.click(screen.getByRole("button", { name: "Conferir respostas" }));
    expect(questions[0].getAttribute("aria-invalid")).toBe("true");
    expect(questions[0].getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(finish).toHaveProperty("disabled", true);

    fireEvent.change(questions[0], { target: { value: "budget" } });
    expect(finish).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Conferir respostas" }));
    expect(questions[0].getAttribute("aria-invalid")).toBe("false");
    expect(finish).toHaveProperty("disabled", false);
    fireEvent.click(finish);

    const completion = screen.getByRole("dialog");
    expect(within(completion).getByRole("button", { name: "Seguir para o Nível 1" })).toHaveProperty("disabled", false);
    fireEvent.click(within(completion).getByRole("button", { name: "Voltar" }));
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "authority" } });
    expect(screen.getByRole("button", { name: "Concluir" })).toHaveProperty("disabled", true);
  });
});
