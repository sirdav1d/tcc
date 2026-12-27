import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVEL_ZERO_CARD_LABELS, LEVEL_ZERO_FLASHCARDS } from "@/constants/level-zero";
import { DIAGNOSIS_STAGES, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { PROBLEM_FACTS } from "@/constants/opportunity-stories";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { HANDOFF_FIELDS } from "@/helpers/game/handoff";
import { buildAttempt, buildSaleAttempt, FULL_CRM } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { buildAttemptNegotiation, finishedNegotiation } from "./support/attempt-negotiation";
import { negotiationLossRule } from "@/helpers/game/level-three-progress";
import type { AttemptHandoff, AttemptView } from "@/types/simulation";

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
    const observed = ["n4.fit-decision", "n4.need-checked"];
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
    const journey = buildJourney({ currentLevel: 5, phase: "simulation", recoveryWinsNeeded: 2, consecutiveSimulationWins: 0 });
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
    const attempt = buildAttempt({ levelId: 3, phase: "boss", status: "game_over", lead, negotiation: buildAttemptNegotiation({ result: { ...finishedNegotiation, mistakes: [{ kind: "early-discount", quote: "Consigo 5% agora." }] } }) });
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

describe("level four review", () => {
  // A fact of the AI may have two sentences.
  const facts = { today: "Edito vídeo o dia todo. À noite eu jogo.", obstacle: "Ele trava toda semana. Ontem perdi uma edição." };
  const order = ["today", "obstacle"] as const;
  // The ended view: it reveals the case, and which facts the lead never told.
  const problem = (told: ReadonlyArray<typeof order[number]>, texts: Record<typeof order[number], string> = facts): NonNullable<AttemptView["diagnosis"]> => ({
    moment: "conversation", questions: 10, hints: [], submissionsLeft: 2, notice: null, draft: null, stages: order.map((id) => ({ id, done: told.includes(id) })),
    result: { need: "Um computador", reason: order.map((id) => texts[id]).join("\n"), diagnosis: "", supports: [], comment: "", missed: order.filter((id) => !told.includes(id)).map((id) => texts[id]) },
  });
  const ended = (moment: "profile" | "problem" | "offer", overrides: Partial<AttemptView> = {}) => buildSaleAttempt(moment, null, {
    status: "game_over", diagnosis: moment === "profile" ? null : problem(moment === "offer" ? order : ["today"]),
    negotiation: moment === "offer" ? buildAttemptNegotiation({ result: finishedNegotiation }) : null,
    observedCriteria: moment === "profile" ? ["n1.decision-qualify"] : ["n1.decision-qualify", "n4.fit-decision"], ...overrides,
  });
  const blocked: AttemptView["checklist"] = [{ id: "segment", label: "Segmento", state: "verified-ok" }, { id: "red-flag:0", label: "Orçamento abaixo de R$ 800", state: "verified-blocking", answer: "Uns R$ 500." }];
  const show = (attempt: AttemptView, feedback = "") => render(<SimulationResult {...resultProps()} feedback={feedback} attempt={attempt} />);
  const review = () => screen.getByRole("region", { name: "Avaliação da tentativa" });
  const parts = () => ["Perfil", "Problema", "Proposta"].filter((name) => screen.queryByRole("region", { name }));
  const items = (name: string) => within(screen.getByRole("list", { name })).getAllByRole("listitem").map((item) => item.textContent!);
  const advice = () => screen.getByText(/^Na próxima conversa/).textContent!;
  const mistake = (kind: "early-discount" | "confrontation") => buildAttemptNegotiation({ result: { ...finishedNegotiation, mistakes: [{ kind, quote: "Consigo 5% agora." }] } });

  it("tells a won match in the order it was played, with the decision, the two facts and the negotiation", () => {
    show(ended("offer", { status: "completed" }));
    expect(parts()).toEqual(["Perfil", "Problema", "Proposta"]);
    const text = review().textContent!;
    expect(text.indexOf("Perfil")).toBeLessThan(text.indexOf(facts.obstacle.slice(1)));
    expect(text.indexOf(facts.obstacle.slice(1))).toBeLessThan(text.indexOf(finishedNegotiation.answer));
    expect(screen.getByText("Você qualificou o lead")).toBeTruthy();
    expect(items("O que Renata contou")).toHaveLength(2);
    expect(screen.queryByRole("list", { name: "O que faltou descobrir" })).toBeNull();
    expect(items("Trechos das etapas")).toHaveLength(3);
  });

  it("shows only the profile when the match ended at the decision, with the server's words about it", () => {
    show(ended("profile", { checklist: blocked }), "O lead confirmou que não atende a este critério: orçamento.");
    expect(parts()).toEqual(["Perfil"]);
    expect(within(screen.getByRole("region", { name: "Perfil" })).getByText("O lead confirmou que não atende a este critério: orçamento.")).toBeTruthy();
    expect(items("O que o lead respondeu")).toHaveLength(2);
  });

  it("still says whether the decision was right, and what stood in the way, without the server's words", () => {
    const verdict = (attempt: AttemptView) => {
      const { unmount } = show(attempt);
      const text = within(screen.getByRole("region", { name: "Perfil" })).getByRole("paragraph").textContent!;
      unmount();
      return text;
    };
    const won = { status: "completed" as const, observedCriteria: ["n1.decision-disqualify", "n4.fit-decision"] };
    const lost = { observedCriteria: ["n1.decision-disqualify"] };
    const unconfirmed = [{ ...blocked[1], state: "pending" as const }];
    const texts = [
      verdict(ended("profile", { checklist: blocked })), verdict(ended("profile", { checklist: unconfirmed })), verdict(ended("profile", { ...won, checklist: blocked })),
      verdict(ended("profile", { ...won, checklist: unconfirmed })), verdict(ended("profile", lost)), verdict(ended("offer")), verdict(ended("offer", { checklist: unconfirmed })),
    ];
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts[0]).toContain("abaixo de R$ 800");
    expect(texts[2]).toContain("abaixo de R$ 800");
  });

  it("shows what was left to discover when the questions about the problem ran out", () => {
    show(ended("problem"));
    expect(parts()).toEqual(["Perfil", "Problema"]);
    expect(items("O que Renata contou")).toEqual([expect.stringContaining(facts.today.slice(1))]);
    const missing = items("O que faltou descobrir");
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain(DIAGNOSIS_STAGES[1].label);
    expect(missing[0]).toContain(facts.obstacle.slice(1));
  });

  it("matches every written fact to its stage", () => {
    const obstacles = Object.values(PROBLEM_FACTS.obstacle).flat();
    for (const [index, { fact }] of obstacles.entries()) {
      const texts = { today: PROBLEM_FACTS.today[index % PROBLEM_FACTS.today.length].fact, obstacle: fact };
      const { unmount } = show(ended("offer", { diagnosis: problem(order, texts) }));
      expect(items("O que Renata contou")).toEqual(order.map((id) => expect.stringContaining(texts[id].slice(1))));
      unmount();
    }
  });

  it("explains each way of losing on its own and says what to do about it", () => {
    const boss = { phase: "boss" as const };
    const losses = [
      ended("profile", { checklist: blocked }), ended("profile", { observedCriteria: ["n1.decision-disqualify"] }), ended("problem"), ended("offer"),
      ended("offer", { ...boss, negotiation: mistake("early-discount") }), ended("offer", { ...boss, negotiation: mistake("confrontation") }), ended("offer", { ...boss, terminationReason: "time_expired" }),
    ];
    const told = losses.map((attempt) => {
      const { unmount } = show(attempt);
      const seen = { cause: review().textContent!, advice: advice() };
      unmount();
      return seen;
    });
    expect(new Set(told.map(({ advice: text }) => text)).size).toBe(losses.length);
    expect(new Set(told.map(({ cause }) => cause)).size).toBe(losses.length);
  });

  it("a mistake that only warned in the simulation is not the reason of the defeat", () => {
    const { unmount } = show(ended("offer", { negotiation: mistake("early-discount") }));
    const warned = advice();
    unmount();
    show(ended("offer"));
    expect(warned).toBe(advice());
  });

  it("says how far the conversation got when the time ran out", () => {
    const timed = { phase: "boss" as const, terminationReason: "time_expired" as const };
    const undecided = { ...timed, observedCriteria: [] };
    const reached = [ended("profile", undecided), ended("problem", timed), ended("problem", { ...timed, diagnosis: problem(order) }), ended("offer", timed)].map((attempt) => {
      const { unmount } = show(attempt);
      const seen = { alert: screen.getByRole("alert").textContent!, parts: parts() };
      unmount();
      return seen;
    });
    expect(new Set(reached.map(({ alert }) => alert)).size).toBe(4);
    expect(reached.map(({ parts: names }) => names.length)).toEqual([1, 2, 2, 3]);
  });

  it("counts the decisions written before the button", () => {
    show(ended("offer", { status: "completed", decisionNotices: { incomplete: 2, mismatch: 0 } }));
    expect(items("Pontos de atenção")).toHaveLength(1);
  });
});

describe("level five review", () => {
  type Result = NonNullable<AttemptHandoff["result"]>;
  const verdicts = HANDOFF_FIELDS.map((field) => ({ field, verdict: field === "budget" ? "wrong" as const : field === "timing" ? "not-said" as const : "right" as const }));
  const passed: Result = { crm: verdicts, report: "Renata precisa de um computador e fechou com a garantia.", wrongTimes: 0, meeting: "quinta-feira, 08/01, às 10h" };
  const convinced = buildAttemptNegotiation({ result: finishedNegotiation, stages: (["acknowledge", "reason", "answer"] as const).map((id) => ({ id, done: true })) });
  function ended(result: Partial<Result> = {}, overrides: Partial<AttemptView> = {}, handoff: Partial<AttemptHandoff> = {}) {
    const sold = buildSaleAttempt("offer", null, { levelId: 5, status: "completed", crm: FULL_CRM, negotiation: convinced, observedCriteria: ["n1.decision-qualify", "n5.fit-decision"] });
    return { ...sold, sale: { ...sold.sale!, moment: "handoff" as const, slots: null, handoff: { reportsLeft: 0, notice: null, ...handoff, result: { ...passed, ...result } } }, ...overrides };
  }
  const show = (attempt: AttemptView) => render(<SimulationResult {...resultProps()} feedback="" attempt={attempt} />);
  const part = () => within(screen.getByRole("region", { name: "Passagem para o closer" }));
  const crm = () => part().getAllByRole("listitem").map((item) => item.textContent!);
  const refused = { status: "game_over" as const };
  const noMeeting = { meeting: null };

  it("adds the handoff after the parts of level four: each field with its value and verdict, the report and the meeting", () => {
    show(ended());
    const headings = screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent);
    expect(headings[0]).toBe("Perfil");
    expect(headings.indexOf("Passagem para o closer")).toBeGreaterThan(headings.indexOf("Proposta"));
    expect(crm()).toHaveLength(HANDOFF_FIELDS.length);
    HANDOFF_FIELDS.forEach((field, index) => { for (const text of [getCrmFieldLabel(field, 5), FULL_CRM[field]]) expect(crm()[index]).toContain(text); });
    const verdictOf = (field: typeof HANDOFF_FIELDS[number]) => crm()[HANDOFF_FIELDS.indexOf(field)].replace(getCrmFieldLabel(field, 5), "").replace(FULL_CRM[field], "");
    expect(new Set([verdictOf("budget"), verdictOf("timing"), verdictOf("contactName")]).size).toBe(3);
    expect(verdictOf("pain")).toBe(verdictOf("contactName"));
    expect(part().getByText(passed.report!, { exact: false })).toBeTruthy();
    expect(part().getByText(passed.meeting!, { exact: false })).toBeTruthy();
  });

  it("says how many times did not fit, only when there were any", () => {
    const text = (wrongTimes: number) => { const { unmount } = show(ended({ wrongTimes })); const seen = screen.getByRole("region", { name: "Passagem para o closer" }).textContent!; unmount(); return seen; };
    const [none, one, two] = [0, 1, 2].map(text);
    expect(new Set([none, one, two]).size).toBe(3);
    expect(one.length).toBeGreaterThan(none.length);
    expect(two).toContain("2 horários");
  });

  it("explains the defeat by the last refused report, and does not blame the negotiation that was won", () => {
    const notice = "Renata não disse isto: “tem pressa”.";
    show(ended(noMeeting, refused, { notice }));
    expect(part().getByRole("alert").textContent).toContain(notice);
    expect(negotiationLossRule(ended(noMeeting, refused))).toBeNull();
    expect(screen.getByText(/^Na próxima conversa/)).toBeTruthy();
  });

  it("tells a timeout before the report from one after it, and has an advice for each way of losing the handoff", () => {
    const timed = { ...refused, phase: "boss" as const, terminationReason: "time_expired" as const };
    const seen = [ended({ ...noMeeting, report: null, crm: [] }, timed), ended(noMeeting, timed), ended(noMeeting, refused, { notice: "Recusado." })].map((attempt) => {
      const { unmount } = show(attempt);
      const texts = { alert: screen.getByRole("alert").textContent, advice: screen.getByText(/^Na próxima conversa/).textContent };
      unmount();
      return texts;
    });
    expect(new Set(seen.map(({ alert }) => alert)).size).toBe(3);
    expect(new Set(seen.map(({ advice }) => advice)).size).toBe(2);
  });

  it("leaves the handoff out when nothing of it happened before the time ran out", () => {
    show(ended({ crm: [], report: null, meeting: null }, { ...refused, phase: "boss", terminationReason: "time_expired" }));
    expect(screen.queryByRole("region", { name: "Passagem para o closer" })).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("gives advice about the CRM too, because its fields alone can refuse the report", () => {
    show(ended(noMeeting, refused, { notice: "Estes campos do CRM não são o que Renata contou: Orçamento." }));
    expect(screen.getByText(/^Na próxima conversa/).textContent).toContain("CRM");
  });

  it("keeps every heading of a part below the title of the part", () => {
    show(ended({}, { decisionNotices: { incomplete: 1, mismatch: 0 } }));
    expect(screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent)).toEqual(["Perfil", "Proposta", "Passagem para o closer"]);
    expect(within(screen.getByRole("region", { name: "Proposta" })).getAllByRole("heading", { level: 4 }).length).toBeGreaterThan(1);
  });

  it("leaves the handoff out of a match that never got there", () => {
    const lost = buildSaleAttempt("offer", null, { levelId: 5, status: "game_over", negotiation: buildAttemptNegotiation({ result: finishedNegotiation }) });
    show({ ...lost, sale: { ...lost.sale!, slots: null, handoff: null } });
    expect(screen.queryByRole("region", { name: "Passagem para o closer" })).toBeNull();
  });

  it.each(["completed", "game_over"] as const)("still opens the result of an old %s attempt, played before the sale existed", (status) => {
    render(<SimulationResult {...resultProps()} attempt={buildAttempt({ status, crm: FULL_CRM })} />);
    expect(screen.getByText(resultProps().feedback)).toBeTruthy();
  });
});
