import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { solveLevelZeroPractice } from "./support/level-zero-ui";
import { logisticsExample } from "./support/level-zero-examples";

vi.mock("@/actions/onboarding", () => ({ prepareLevelZeroExamplesAction: vi.fn(async () => ({ ok: true, example: logisticsExample })) }));

vi.mock("canvas-confetti", async () => (await import("./support/level-zero-ui")).createConfettiMock());

describe("LevelZeroWorkspace onboarding", () => {
  it("requires CRM practice and corrected answers before offering level one", async () => {
    render(<LevelZeroWorkspace onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Avançar" }));
    await screen.findByRole("button", { name: "Ver perfis DiSC" });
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

    await screen.findByRole("textbox", { name: "Empresa" });
    expect(screen.getAllByRole("textbox")).toHaveLength(7);
    fireEvent.change(screen.getByRole("textbox", { name: "Empresa" }), { target: { value: "Acme B2B" } });
    const methodologyButton = screen.getByRole("button", { name: "Continuar para metodologia" });
    expect(methodologyButton).toHaveProperty("disabled", false);
    fireEvent.click(methodologyButton);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("textbox", { name: "Empresa" })).toHaveProperty("value", "Acme B2B");
    fireEvent.click(screen.getByRole("button", { name: "Continuar para metodologia" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver mais" }));

    const practiceButton = screen.getByRole("button", { name: "Praticar BANT" });
    expect(practiceButton).toHaveProperty("disabled", true);
    screen.getAllByTestId("methodology-flip-card").forEach((card) => fireEvent.click(card));
    fireEvent.click(practiceButton);

    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Conferir resposta" })).toHaveProperty("disabled", true);
    const first = screen.getByRole("combobox");
    fireEvent.change(first, { target: { value: "authority" } });
    fireEvent.click(screen.getByRole("button", { name: "Conferir resposta" }));
    expect(first.getAttribute("aria-invalid")).toBe("true");
    expect(first.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Próxima" })).toBeNull();
    solveLevelZeroPractice();
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }));

    const completion = screen.getByRole("dialog");
    expect(within(completion).getByRole("button", { name: "Seguir para o Nível 1" })).toHaveProperty("disabled", false);
    fireEvent.click(within(completion).getByRole("button", { name: "Voltar" }));
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "authority" } });
    expect(screen.queryByRole("button", { name: "Concluir" })).toBeNull();
  });
});
