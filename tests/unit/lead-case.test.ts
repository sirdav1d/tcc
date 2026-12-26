import { describe, expect, it } from "vitest";
import { acceptedClues, caseIsPlayable, completedStages, conversationMoment } from "@/helpers/game/lead-case";
import { caseOpening as opening, leadCase } from "./support/lead-case";

describe("caso do lead", () => {
  it("recusa um caso que o jogador não teria como resolver", () => {
    expect(caseIsPlayable(leadCase, opening, [])).toBe(true);
    expect(caseIsPlayable({ ...leadCase, clues: leadCase.clues.map((clue) => clue.stage === "goal" ? { ...clue, decisive: false } : clue) }, opening, [])).toBe(false);
  });
  it("recusa abertura repetida ou que já entrega a conclusão", () => {
    expect(caseIsPlayable(leadCase, opening, [opening.toUpperCase()])).toBe(false);
    expect(caseIsPlayable(leadCase, `${opening} Preciso de ${leadCase.need}.`, [])).toBe(false);
  });
  it("recusa abertura que já conta o problema ou como é hoje", () => {
    expect(caseIsPlayable(leadCase, "Oi! Meu notebook engasga nos jogos e quero colocar mais memória.", [])).toBe(false);
    expect(caseIsPlayable(leadCase, "Oi! Comprei um notebook em 2019 e quero colocar mais memória.", [])).toBe(false);
  });
  it("só aceita a última fala que pergunta se o vendedor entendeu o lead", () => {
    const withReady = (ready: string) => caseIsPlayable({ ...leadCase, closing: { ...leadCase.closing, ready } }, opening, []);
    for (const ready of ["Entendeu o problema?", "Deu pra entender o que eu tô passando? 😅", "Consegui me explicar bem?", "O problema ficou claro para você?"]) expect(withReady(ready)).toBe(true);
    for (const ready of ["Contei a situação principal.", "Entendi meu problema?", "O que você faria no meu lugar?"]) expect(withReady(ready)).toBe(false);
  });
  it("recusa dica que contém a conclusão", () => {
    const clues = leadCase.clues.map((clue, index) => index ? clue : { ...clue, question: `Já pensou em ${leadCase.need}?` });
    expect(caseIsPlayable({ ...leadCase, clues }, opening, [])).toBe(false);
  });
  it("com pedido certo, a abertura pode dizer do que o lead precisa", () => {
    const fits = { ...leadCase, requestFits: true, need: leadCase.request };
    expect(caseIsPlayable(fits, `Oi! ${leadCase.request}`, [])).toBe(true);
  });
  it("só aceita a pista cujo trecho está na fala", () => {
    const reply = "Comprei em 2019, já veio com 16 GB.";
    expect(acceptedClues([{ clueId: "today-1", quote: "comprei em 2019" }, { clueId: "today-2", quote: "tenho 32 GB" },
      { clueId: "x", quote: "Comprei" }, { clueId: "goal-1", quote: "" }], leadCase.clues, reply)).toEqual([{ clueId: "today-1", quote: "comprei em 2019" }]);
  });
  it("conta a pista que a fala trouxe quase inteira, mesmo quando a IA não avisa", () => {
    const reply = "Ah, eu quero jogar os lançamentos com os amigos, né?";
    expect(acceptedClues([], leadCase.clues, reply)).toEqual([{ clueId: "goal-1", quote: reply }]);
    expect(acceptedClues([{ clueId: "goal-1", quote: "quero jogar os lançamentos" }], leadCase.clues, reply)).toEqual([{ clueId: "goal-1", quote: "quero jogar os lançamentos" }]);
    expect(acceptedClues([], leadCase.clues, "Jogo com os amigos de vez em quando.")).toEqual([]);
  });
  it("recusa a pista cujo trecho fala de outra coisa", () => {
    const reply = "A lentidão acontece ao abrir arquivos grandes de projetos.";
    expect(acceptedClues([{ clueId: "obstacle-2", quote: "ao abrir arquivos grandes" }], leadCase.clues, reply)).toEqual([]);
    expect(acceptedClues([{ clueId: "obstacle-2", quote: "Já formatei" }], leadCase.clues, "Já formatei.")).toHaveLength(1);
  });
  it("completa a etapa só com todas as pistas decisivas dela", () => {
    expect(completedStages(leadCase.clues, new Set(["today-1"]))).toEqual([]);
    expect(completedStages(leadCase.clues, new Set(["today-1", "today-2", "goal-1"]))).toEqual(["today", "goal"]);
  });
  it.each([[0, 0, "conversation"], [2, 9, "conversation"], [3, 4, "ready"], [2, 10, "closed"], [3, 10, "closed"]] as const)(
    "com %i etapas e %i perguntas, o momento é %s", (completed, questions, moment) => {
      expect(conversationMoment({ completed, questions })).toBe(moment);
    });
});
