import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVEL_ZERO_CARD_LABELS, LEVEL_ZERO_FLASHCARDS } from "@/constants/level-zero";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { buildAttemptNegotiation, finishedNegotiation } from "./support/attempt-negotiation";
import { negotiationLossRule } from "@/helpers/game/level-three-progress";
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

  it.each([1, 3, 4, 5] as const)("labels every criterion of level %s when none was observed", (levelId) => {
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
  it.each([["decision-qualify", "Você qualificou o lead"], ["decision-disqualify", "Você desqualificou o lead"]])("mostra a decisão tomada na vitória e na derrota (%s)", (id, label) => {
    for (const status of ["completed", "game_over"] as const) {
      const { unmount } = render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, status, checklist, observedCriteria: [`n1.${id}`] })} />);
      expect(screen.getByText(label)).toBeTruthy();
      unmount();
    }
  });
  it("não atribui uma decisão a quem não decidiu", () => {
    const checklist = [{ id: "red-flag:0", label: "Orçamento abaixo de R$ 800", state: "verified-blocking" as const }];
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 1, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist })} />);
    expect(screen.queryByText("Você desqualificou o lead")).toBeNull();
  });
  it("no tempo esgotado, só aponta critérios em aberto quando algum ficou sem resposta", () => {
    const blocking = { id: "red-flag:0", label: "Revenda", state: "verified-blocking" as const };
    const alertFor = (state: "pending" | "verified-ok", others: AttemptView["checklist"] = []) => {
      const { unmount } = render(<SimulationResult {...resultProps()} feedback="" attempt={buildAttempt({ levelId: 1, phase: "boss", status: "game_over", terminationReason: "time_expired", checklist: [{ id: "segment", label: "Segmento", state }, ...others] })} />);
      const text = screen.getByRole("alert").textContent;
      unmount();
      return text;
    };
    expect(alertFor("pending")).not.toBe(alertFor("verified-ok"));
    expect(alertFor("pending", [blocking])).toBe(alertFor("pending"));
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
  const result = {
    need: "Trocar a memória e a placa de vídeo do notebook.",
    reason: "Ele engasga nos lançamentos e quer jogar com os amigos.",
    diagnosis: "Ele precisa de um notebook com placa de vídeo, porque engasga nos jogos novos.",
    supports: [{ diagnosisQuote: "engasga nos jogos novos", leadQuote: "Engasga nos lançamentos." }],
    missed: ["Ele joga com os amigos no fim de semana."],
    comment: "Boa conclusão, com um apoio só.",
  };
  const diagnosis = (overrides: Partial<NonNullable<AttemptView["diagnosis"]>> = {}): NonNullable<AttemptView["diagnosis"]> => ({
    moment: "closed", questions: 10, stages: [], hints: [], submissionsLeft: 0, notice: null, draft: null, result, ...overrides,
  });

  it("shows the written diagnosis with each support next to the lead's words", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", diagnosis: diagnosis() })} />);
    const section = within(screen.getByRole("region", { name: "Diagnóstico escrito" }));
    expect(section.getByText(result.need)).toBeTruthy();
    expect(section.getByText(result.diagnosis)).toBeTruthy();
    expect(section.getByText(`“${result.supports[0].diagnosisQuote}”`)).toBeTruthy();
    expect(section.getByText(result.supports[0].leadQuote, { exact: false })).toBeTruthy();
  });

  it("lists the decisive facts the diagnosis missed", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", diagnosis: diagnosis() })} />);
    expect(within(screen.getByRole("list", { name: "Pistas que faltaram" })).getAllByRole("listitem")).toHaveLength(1);
  });

  it("tells the player which rule was missing when the attempt was lost", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "game_over", diagnosis: diagnosis({ notice: "Faltou citar duas coisas." }) })} />);
    expect(screen.getByText("Faltou citar duas coisas.")).toBeTruthy();
  });
  it("starts the need and the reason with a capital letter, whoever wrote them", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", diagnosis: diagnosis({ result: { ...result, need: "um computador novo", reason: "o atual trava" } }) })} />);
    expect(screen.getByText("Um computador novo")).toBeTruthy();
    expect(screen.getByText("O atual trava")).toBeTruthy();
  });
  it("shows no written diagnosis while the attempt has no result", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", diagnosis: diagnosis({ result: null }) })} />);
    expect(screen.queryByRole("region", { name: "Diagnóstico escrito" })).toBeNull();
  });

  it("gives level two no decision badge", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 2, status: "completed", diagnosis: diagnosis() })} />);
    expect(screen.queryByText("Você avançou o lead")).toBeNull();
    expect(screen.queryByText("Você desqualificou o lead")).toBeNull();
  });

  it("explains a timed-out challenge without criteria to tick", () => {
    render(<SimulationResult {...resultProps()} feedback="" attempt={buildAttempt({ levelId: 2, phase: "boss", status: "game_over", terminationReason: "time_expired", diagnosis: diagnosis({ result: null }) })} />);
    expect(screen.getByRole("alert").textContent).toContain("O diagnóstico não foi enviado a tempo.");
  });
});

describe("level three review", () => {
  const lead = { name: "Bianca Souza", role: null, disc: null };
  const allDone = [{ id: "acknowledge" as const, done: true }, { id: "reason" as const, done: true }, { id: "answer" as const, done: true }];
  const won = (overrides: Partial<NonNullable<AttemptView["negotiation"]>> = {}) => buildAttemptNegotiation({ stages: allDone, result: finishedNegotiation, ...overrides });

  it("o resultado mostra o motivo, a condição, os trechos e os erros", () => {
    const negotiation = won({ result: { ...finishedNegotiation, mistakes: [{ kind: "promise", quote: "Garantia de 5 anos." }] } });
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 3, status: "completed", lead, negotiation })} />);
    const region = within(screen.getByRole("region", { name: "Avaliação da tentativa" }));
    expect(region.getByText("Meu último notebook quebrou em um ano.")).toBeTruthy();
    expect(region.getByText(finishedNegotiation.answer)).toBeTruthy();
    expect(within(region.getByRole("list", { name: "Trechos das etapas" })).getAllByRole("listitem")).toHaveLength(3);
    expect(within(region.getByRole("list", { name: "Erros da conversa" })).getByText(/Garantia de 5 anos\./)).toBeTruthy();
    expect(region.queryByRole("list", { name: "Etapas que faltaram" })).toBeNull();
  });

  it("lista as etapas que faltaram quando a partida acabou sem convencer", () => {
    const negotiation = won({ stages: [{ id: "acknowledge", done: true }, { id: "reason", done: false }, { id: "answer", done: false }] });
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 3, status: "game_over", lead, negotiation, messages: [{ id: "u", role: "user", content: "Oi." }] })} />);
    expect(within(screen.getByRole("list", { name: "Etapas que faltaram" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("explica a derrota pela regra que faltou, e não a repete quando o tempo acabou", () => {
    const attempt = buildAttempt({ levelId: 3, phase: "boss", status: "game_over", lead, negotiation: won({ result: { ...finishedNegotiation, mistakes: [{ kind: "early-discount", quote: "Consigo 5% agora." }] } }) });
    const rule = negotiationLossRule(attempt);
    expect(rule).not.toBeNull();
    const { unmount } = render(<SimulationResult {...resultProps()} attempt={attempt} />);
    expect(screen.getByRole("region", { name: "Avaliação da tentativa" }).textContent).toContain(rule!);
    unmount();
    const timed = buildAttempt({ ...attempt, terminationReason: "time_expired" });
    render(<SimulationResult {...resultProps()} attempt={timed} />);
    expect(screen.getByRole("alert").textContent).toContain("Bianca");
    expect(screen.getByRole("region", { name: "Avaliação da tentativa" }).textContent).not.toContain(rule!);
  });

  it("o tempo esgotado diz que faltou convencer o lead, usando o nome dele na frase", () => {
    const attempt = buildAttempt({ levelId: 3, phase: "boss", status: "game_over", terminationReason: "time_expired", lead, negotiation: won() });
    render(<SimulationResult {...resultProps()} attempt={attempt} />);
    expect(screen.getByRole("alert").textContent).toContain("Bianca");
    expect(screen.queryByRole("list", { name: "Erros da conversa" })).toBeNull();
  });

  it("o resultado funciona numa partida antiga, sem o caso", () => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ levelId: 3, status: "game_over", negotiation: null })} />);
    expect(screen.getByText(resultProps().feedback)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Trechos das etapas" })).toBeNull();
  });
});
