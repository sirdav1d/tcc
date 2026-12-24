import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVEL_ZERO_CARD_LABELS, LEVEL_ZERO_FLASHCARDS } from "@/constants/level-zero";
import { LEVEL_TWO_STEPS, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import type { AttemptView } from "@/types/simulation";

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
    expect(progress.getAttribute("aria-valuetext")).toBe("1 de 2 vitórias seguidas");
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

  it("exposes the practice progress and offers the next simulation", () => {
    const props = resultProps();
    render(<SimulationResult {...props} attempt={buildAttempt({ levelId: 1, status: "completed" })} journey={buildJourney({ currentLevel: 1, phase: "simulation", consecutiveSimulationWins: 2 })} />);
    expect(screen.getByRole("progressbar", { name: "Simulações para liberar o desafio" }).getAttribute("aria-valuenow")).toBe("50");
    fireEvent.click(screen.getByRole("button", { name: "Próxima simulação" }));
    expect(props.onContinue).toHaveBeenCalledOnce();
  });
});

describe("level one review", () => {
  it.each([
    [[{ id: "segment", label: "Segmento", state: "verified-ok" as const }], "Você avançou o lead"],
    [[{ id: "red-flag:0", label: "Orçamento abaixo de R$ 800", state: "verified-blocking" as const }], "Você desqualificou o lead"],
  ])("mostra a decisão que venceu o Nível 1", (checklist, decision) => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, status: "completed", checklist })} />);
    expect(screen.getByText(decision)).toBeTruthy();
  });
  it("não atribui uma decisão a quem perdeu", () => {
    const checklist = [{ id: "red-flag:0", label: "Orçamento abaixo de R$ 800", state: "verified-blocking" as const }];
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist })} />);
    expect(screen.queryByText("Você desqualificou o lead")).toBeNull();
  });
  it("no tempo esgotado, só aponta critérios em aberto quando algum ficou sem resposta", () => {
    const alertFor = (state: "pending" | "verified-ok") => {
      const { unmount } = render(<SimulationResult {...resultProps()} feedback="" attempt={buildAttempt({ levelId: 1, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist: [{ id: "segment", label: "Segmento", state }] })} />);
      const text = screen.getByRole("alert").textContent;
      unmount();
      return text;
    };
    expect(alertFor("pending")).not.toBe(alertFor("verified-ok"));
  });
  const checklist = [{ id: "segment", label: "Segmento", state: "verified-ok" as const, answer: "É para a empresa." },
    { id: "red-flag:0", label: "Orçamento abaixo de R$ 800", state: "verified-blocking" as const, answer: "Uns R$ 500." }];
  it("lists each criterion with the lead's words and the player's slips", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, status: "completed", checklist, decisionNotices: { incomplete: 2, mismatch: 0 } })} />);
    const review = screen.getByRole("list", { name: "O que o lead respondeu" });
    expect(within(review).getAllByRole("listitem")).toHaveLength(2);
    for (const { answer } of checklist) expect(review.textContent).toContain(answer);
    expect(within(screen.getByRole("list", { name: "Pontos de atenção" })).getAllByRole("listitem")).toHaveLength(1);
  });
  it("treats what was left open as unnecessary only after a blocking answer decided the conversation", () => {
    const open = { id: "red-flag:1", label: "Entrega em menos de 48 horas", state: "pending" as const };
    const openState = (attempt: Partial<AttemptView>) => {
      const { unmount } = render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, checklist: [...checklist, open], ...attempt })} />);
      const text = screen.getAllByRole("listitem").find((item) => item.textContent?.includes("48 horas"))!.textContent;
      unmount();
      return text;
    };
    expect(openState({ status: "completed" })).not.toBe(openState({ phase: "boss", status: "game_over", terminationReason: "time_expired" }));
  });
  it("still works for attempts without quotes or notices", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, status: "completed", checklist: [{ id: "segment", label: "Segmento", state: "verified-ok" }] })} />);
    expect(screen.getByRole("list", { name: "O que o lead respondeu" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Pontos de atenção" })).toBeNull();
  });
  it("explains a timed-out challenge even though the hidden feedback is empty", () => {
    render(<SimulationResult {...resultProps()} feedback="" attempt={buildAttempt({ levelId: 1, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist })} />);
    expect(screen.queryByText("Feedback indisponível")).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
  it("adds the conversation tip of the lead's DiSC profile", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ status: "completed", lead: { name: "Aline", role: "Gerente", disc: "C" } })} />);
    expect(screen.getByText(LEVEL_ZERO_FLASHCARDS.find(({ id }) => id === "disc-c")!.answer)).toBeTruthy();
  });
});

describe("level two review", () => {
  const checklist = LEVEL_TWO_STEPS.map(({ id, label }, index) => ({ id, label, state: index === 0 ? "answered" as const : "pending" as const }));
  const notices = (overrides: Partial<NonNullable<AttemptView["diagnosisNotices"]>>) => ({ earlyOffer: 0, earlySummary: 0, incompleteSummary: 0, wrongSummary: 0, ...overrides });

  it("lists every level two step the lead answered or left open", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", checklist })} />);
    expect(within(screen.getByRole("list", { name: "O que o lead respondeu" })).getAllByRole("listitem")).toHaveLength(LEVEL_TWO_STEPS.length);
  });

  it("shows one attention point per kind of slip, repeated as many times as it happened", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", checklist, diagnosisNotices: notices({ earlyOffer: 1, wrongSummary: 2 }) })} />);
    expect(within(screen.getByRole("list", { name: "Pontos de atenção" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("counts a rude message as an attention point, also when the attempt has no count for it", () => {
    const pointsFor = (extra: { confrontation?: number }) => {
      const { unmount } = render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", checklist, diagnosisNotices: notices({ earlyOffer: 1, ...extra }) })} />);
      const count = within(screen.getByRole("list", { name: "Pontos de atenção" })).getAllByRole("listitem").length;
      unmount();
      return count;
    };
    expect(pointsFor({ confrontation: 1 })).toBe(2);
    expect(pointsFor({})).toBe(1);
  });

  it("hides the attention points when the level two slips are all zero", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", checklist, diagnosisNotices: notices({}) })} />);
    expect(screen.queryByRole("list", { name: "Pontos de atenção" })).toBeNull();
  });

  it("gives level two no decision badge, even after every step was answered", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", checklist: checklist.map((item) => ({ ...item, state: "answered" as const })) })} />);
    expect(screen.queryByText("Você avançou o lead")).toBeNull();
    expect(screen.queryByText("Você desqualificou o lead")).toBeNull();
  });

  it("points a timed-out level two to the open steps instead of saying the answers were enough", () => {
    const alertFor = (items: typeof checklist) => {
      const { unmount } = render(<SimulationResult {...resultProps()} feedback="" attempt={buildAttempt({ levelId: 2, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist: items })} />);
      const text = screen.getByRole("alert").textContent;
      unmount();
      return text;
    };
    const answered = checklist.map((item) => ({ ...item, state: "answered" as const }));
    expect(alertFor(checklist)).not.toBe(alertFor(answered));
  });

  it("advises a lost level two on the steps left open, not always the same text", () => {
    const adviceFor = (answered: number) => {
      const items = checklist.map((item, index) => ({ ...item, state: index < answered ? "answered" as const : "pending" as const }));
      const { unmount } = render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist: items })} />);
      const text = screen.getByText(/^Na próxima conversa:/).textContent!;
      unmount();
      return text;
    };
    const [cause, , impact, summary] = LEVEL_TWO_STEPS.map(({ instruction }) => instruction.slice(1, -1));
    expect(adviceFor(0)).toContain(cause);
    const afterTwo = adviceFor(2);
    expect(afterTwo).not.toContain(cause);
    for (const step of [impact, summary]) expect(afterTwo).toContain(step);
  });
});
