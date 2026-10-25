import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";

function resultProps() {
  return {
    attempt: buildAttempt({ status: "game_over" }),
    journey: buildJourney(),
    feedback: "A resposta confirmou o problema, mas faltou investigar o impacto.",
    pending: false,
    onContinue: vi.fn(),
    onViewConversation: vi.fn(),
  };
}

describe("simulation result", () => {
  it("keeps the result absent until the attempt has ended", () => {
    const { container } = render(<SimulationResult {...resultProps()} attempt={buildAttempt({ patience: 0 })} />);
    expect(container.childElementCount).toBe(0);
  });

  it("shows the supplied feedback and keeps the page heading hierarchy", () => {
    const props = resultProps();
    render(<SimulationResult {...props} />);
    expect(screen.getByText(props.feedback)).toBeTruthy();
    const heading = screen.getByRole("heading", { level: 2 });
    expect(screen.getByRole("region", { name: heading.textContent! })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("dispatches conversation review and continuation independently", () => {
    const props = resultProps();
    render(<SimulationResult {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver conversa" }));
    expect(props.onViewConversation).toHaveBeenCalledOnce();
    expect(props.onContinue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(props.onContinue).toHaveBeenCalledOnce();
  });

  it("prevents another continuation while the parent is pending", () => {
    const props = { ...resultProps(), pending: true };
    render(<SimulationResult {...props} />);
    const continueButton = screen.getByRole("button", { name: "Tentar novamente" });
    expect(continueButton).toHaveProperty("disabled", true);
    fireEvent.click(continueButton);
    expect(props.onContinue).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Ver conversa" })).toHaveProperty("disabled", false);
  });

  it("repeats a completed simulation without advancing and respects pending state", () => {
    const props = { ...resultProps(), attempt: buildAttempt({ status: "completed" }), onRestart: vi.fn() };
    const { rerender } = render(<SimulationResult {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Repetir simulação" }));
    expect(props.onRestart).toHaveBeenCalledOnce();
    expect(props.onContinue).not.toHaveBeenCalled();
    rerender(<SimulationResult {...props} pending />);
    const repeatButton = screen.getByRole("button", { name: "Repetir simulação" });
    expect(repeatButton).toHaveProperty("disabled", true);
    fireEvent.click(repeatButton);
    expect(props.onRestart).toHaveBeenCalledOnce();
  });

  it("exposes recovery progress from the journey to assistive technology", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ status: "completed" })} journey={buildJourney({ recoveryWinsNeeded: 1, consecutiveSimulationWins: 1 })} />);
    const progress = screen.getByRole("progressbar", { name: "Recuperação do desafio" });
    expect(progress.getAttribute("aria-valuenow")).toBe("50");
    expect(progress.getAttribute("aria-valuetext")).toBe("1 de 2 vitórias consecutivas");
  });

  it("offers foundations review on track completion and returns its focus origin", () => {
    const props = resultProps();
    const review = vi.fn();
    render(<SimulationResult {...props} attempt={buildAttempt({ status: "completed", phase: "boss", levelId: 5 })} journey={buildJourney({ currentLevel: 5, completedLevels: [0, 1, 2, 3, 4, 5] })} onReviewFoundations={review} />);
    const reviewButton = screen.getByRole("button", { name: "Revisar fundamentos" });
    fireEvent.click(reviewButton);
    expect(review).toHaveBeenCalledWith(reviewButton);
    expect(props.onContinue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Revisar o Nível 5" }));
    expect(props.onContinue).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Ver conversa" }));
    expect(props.onViewConversation).toHaveBeenCalledOnce();
  });

  it("indicates missing feedback without fabricating an assessment", () => {
    render(<SimulationResult {...resultProps()} feedback="  " />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeTruthy();
  });
});
