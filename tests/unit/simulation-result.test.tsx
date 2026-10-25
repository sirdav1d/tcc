import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVEL_ZERO_CARD_LABELS } from "@/constants/level-zero";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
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
    const { container } = render(<SimulationResult {...resultProps()} attempt={buildAttempt()} />);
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

  it("explains a time-expired boss loss and lists missing criteria", () => {
    const observed = ["n4.budget-checked", "n4.authority-checked"];
    const attempt = buildAttempt({ levelId: 4, phase: "boss", status: "game_over", terminationReason: "time_expired", observedCriteria: observed });
    render(<SimulationResult {...resultProps()} attempt={attempt} />);
    const cause = screen.getByRole("alert");
    const expected = PEDAGOGY_RUBRICS[4].criteria.filter((id) => !observed.includes(`n4.${id}`)).map((id) => ANALYTICS_GAP_LABELS[id]);
    expect(expected).toHaveLength(PEDAGOGY_RUBRICS[4].criteria.length - observed.length);
    expect(within(cause).getAllByRole("listitem").map((item) => item.textContent)).toEqual(expected);
  });

  it.each([1, 2, 3, 4, 5] as const)("labels every criterion of level %s when none was observed", (levelId) => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId, phase: "boss", status: "game_over", terminationReason: "time_expired" })} />);
    const labels = within(screen.getByRole("alert")).getAllByRole("listitem").map((item) => item.textContent);
    expect(labels).toEqual(PEDAGOGY_RUBRICS[levelId].criteria.map((id) => ANALYTICS_GAP_LABELS[id]));
  });

  it("states the cause of a manipulation loss without listing criteria", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ status: "game_over", terminationReason: "prompt_injection" })} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("adds no cause notice to a loss that has no termination reason", () => {
    render(<SimulationResult {...resultProps()} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["D", "I", "S", "C"] as const)("reveals the lead disc profile %s on the result", (disc) => {
    const lead = { name: "Bruno Moreira", role: "Head de vendas", disc };
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ status: "game_over", lead })} />);
    expect(screen.getByText(LEVEL_ZERO_CARD_LABELS[`disc-${disc.toLowerCase()}`].title)).toBeTruthy();
    expect(screen.getByText(lead.name, { exact: false })).toBeTruthy();
  });

  it("reveals the lead disc profile on a won attempt too", () => {
    const lead = { name: "Aline Duarte", role: "Gerente comercial", disc: "C" as const };
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ status: "completed", lead })} />);
    expect(screen.getByText(LEVEL_ZERO_CARD_LABELS["disc-c"].title)).toBeTruthy();
  });

  it("shows no lead profile when the attempt has no lead", () => {
    render(<SimulationResult {...resultProps()} />);
    for (const label of ["disc-d", "disc-i", "disc-s", "disc-c"]) expect(screen.queryByText(LEVEL_ZERO_CARD_LABELS[label].title)).toBeNull();
  });

  it("restarts a boss loss into recovery", () => {
    const props = resultProps();
    const journey = buildJourney({ currentLevel: 4, phase: "simulation", recoveryWinsNeeded: 2, consecutiveSimulationWins: 0 });
    render(<SimulationResult {...props} attempt={buildAttempt({ phase: "boss", status: "game_over", terminationReason: "time_expired" })} journey={journey} />);
    expect(screen.getByRole("progressbar", { name: "Recuperação do desafio" }).getAttribute("aria-valuenow")).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Voltar à simulação" }));
    expect(props.onContinue).toHaveBeenCalledOnce();
  });
});
