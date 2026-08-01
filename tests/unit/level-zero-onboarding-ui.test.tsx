import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";

const { confettiCreateMock, confettiInstanceMock } = vi.hoisted(() => ({
  confettiCreateMock: vi.fn(),
  confettiInstanceMock: Object.assign(vi.fn(() => Promise.resolve()), {
    reset: vi.fn(),
  }),
}));

vi.mock("canvas-confetti", () => {
  const confettiMock = Object.assign(vi.fn(() => Promise.resolve()), {
    create: confettiCreateMock,
  });
  confettiCreateMock.mockReturnValue(confettiInstanceMock);

  return {
    default: confettiMock,
  };
});

describe("LevelZeroWorkspace onboarding dialog", () => {
  beforeEach(() => {
    confettiCreateMock.mockClear();
    confettiInstanceMock.mockClear();
    confettiInstanceMock.reset.mockClear();
  });

  it("guides level zero through SDR, DiSC, CRM, lead form and tenant methodology", async () => {
    render(
      <LevelZeroWorkspace
        onComplete={vi.fn()}
        salesFramework="SPIN + BANT adaptado"
      />
    );

    const sdrDialog = screen.getByRole("dialog", {
      name: "Boas-vindas ao treino SDR",
    });
    expect(within(sdrDialog).getByText("Qual é o papel de um SDR?")).toBeTruthy();
    expect(
      within(sdrDialog).getByText(/avance no seu ritmo/i)
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /DiSC D/ })).toBeNull();
    expect(document.body.textContent).not.toContain("Fundamentos do SDR");
    expect(document.body.textContent).not.toContain("CRM de passagem");

    fireEvent.click(within(sdrDialog).getByRole("button", { name: "Avançar" }));

    const discDialog = screen.getByRole("dialog", {
      name: "Leia o jeito do lead",
    });
    expect(within(discDialog).getByText("O que é DiSC?")).toBeTruthy();
    expect(within(discDialog).getByRole("button", { name: "Voltar" })).toBeTruthy();

    fireEvent.click(within(discDialog).getByRole("button", { name: "Voltar" }));
    expect(
      screen.getByRole("dialog", { name: "Boas-vindas ao treino SDR" })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Avançar" }));

    fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));

    const cardsDialog = screen.getByRole("dialog", {
      name: "Quatro perfis para orientar sua abordagem",
    });
    expect(within(cardsDialog).getByRole("button", { name: "Voltar" })).toBeTruthy();

    fireEvent.click(within(cardsDialog).getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("dialog", { name: "Leia o jeito do lead" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Ver perfis DiSC" }));

    const reviewedCardsDialog = screen.getByRole("dialog", {
      name: "Quatro perfis para orientar sua abordagem",
    });
    const crmButton = within(reviewedCardsDialog).getByRole("button", {
      name: "Continuar para o CRM",
    });

    const flipCards = within(reviewedCardsDialog).getAllByTestId("disc-flip-card");
    expect(flipCards).toHaveLength(4);
    for (const flipCard of flipCards) {
      expect(flipCard.className).toContain("min-h-72");
      expect(flipCard.className).toContain("overflow-hidden");
    }
    expect(crmButton).toHaveProperty("disabled", true);

    const firstDiscCard = within(reviewedCardsDialog).getByRole("button", {
      name: "DiSC D",
    });
    expect(firstDiscCard.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(firstDiscCard);
    expect(firstDiscCard.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(firstDiscCard);
    expect(firstDiscCard.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(firstDiscCard);

    for (const profile of ["DiSC I", "DiSC S", "DiSC C"]) {
      fireEvent.click(
        within(reviewedCardsDialog).getByRole("button", { name: profile })
      );
    }

    expect(crmButton).toHaveProperty("disabled", false);
    fireEvent.click(crmButton);

    const crmDialog = screen.getByRole("dialog", {
      name: "CRM é memória da conversa",
    });
    expect(within(crmDialog).getByText("Por que preencher o CRM?")).toBeTruthy();
    fireEvent.click(
      within(crmDialog).getByRole("button", { name: "Ver formulário de lead" })
    );

    const leadFormDialog = screen.getByRole("dialog", {
      name: "Cadastro simples de lead",
    });
    fireEvent.change(within(leadFormDialog).getByLabelText("Empresa"), {
      target: { value: "Acme B2B" },
    });
    fireEvent.change(within(leadFormDialog).getByLabelText("Nome do lead"), {
      target: { value: "Marina Alves" },
    });
    expect(within(leadFormDialog).getByDisplayValue("Acme B2B")).toBeTruthy();
    fireEvent.click(
      within(leadFormDialog).getByRole("button", {
        name: "Continuar para metodologia",
      })
    );

    const methodologyIntroDialog = screen.getByRole("dialog", {
      name: "A Metodologia de vendas",
    });
    expect(
      within(methodologyIntroDialog).getByText(/SPIN \+ BANT adaptado/)
    ).toBeTruthy();
    fireEvent.click(
      within(methodologyIntroDialog).getByRole("button", {
        name: "Ver mais",
      })
    );

    const methodologyCardsDialog = screen.getByRole("dialog", {
      name: "Aplicações do método",
    });
    const methodologyCards = within(methodologyCardsDialog).getAllByTestId(
      "methodology-flip-card"
    );
    expect(methodologyCards).toHaveLength(6);
    const reviewButton = within(methodologyCardsDialog).getByRole("button", {
      name: "Concluir",
    });
    expect(reviewButton).toHaveProperty("disabled", true);

    for (const card of methodologyCards) {
      fireEvent.click(card);
    }

    expect(reviewButton).toHaveProperty("disabled", false);
    fireEvent.click(reviewButton);

    const completionDialog = screen.getByRole("dialog", {
      name: "Obrigado por concluir o Nível 0",
    });
    expect(
      within(completionDialog).getByRole("button", { name: "Seguir para o Nível 1" })
    ).toBeTruthy();
    expect(confettiCreateMock).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({ resize: true, useWorker: false })
    );
    await waitFor(() => expect(confettiInstanceMock).toHaveBeenCalledTimes(1));

    fireEvent.click(within(completionDialog).getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
    expect(confettiInstanceMock).toHaveBeenCalledTimes(1);
  });

});
