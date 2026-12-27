import { describe, expect, it } from "vitest";
import { acceptedClues, caseIsPlayable, completedStages, conversationMoment, spokenText, withoutRepetition } from "@/helpers/game/lead-case";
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
  it("recusa a necessidade com ficha técnica, que o vendedor não tem como descobrir", () => {
    expect(caseIsPlayable({ ...leadCase, need: "um computador com processador i9 e 32 GB de memória" }, opening, [])).toBe(false);
  });
  it("recusa a necessidade ou o motivo escritos sem acento", () => {
    expect(caseIsPlayable({ ...leadCase, need: "uma estacao de trabalho" }, opening, [])).toBe(false);
    expect(caseIsPlayable({ ...leadCase, reason: "As operacoes pesadas exigem mais vídeo." }, opening, [])).toBe(false);
  });
  it("com pedido errado, recusa a necessidade que é o mesmo produto do pedido", () => {
    const sameProduct = { ...leadCase, request: "comprar um computador potente", need: "um computador de alto desempenho" };
    expect(caseIsPlayable(sameProduct, "Oi! Quero um computador potente.", [])).toBe(false);
    expect(caseIsPlayable({ ...sameProduct, requestFits: true }, "Oi! Quero um computador potente.", [])).toBe(true);
    expect(caseIsPlayable({ ...sameProduct, request: "comprar um monitor maior" }, "Oi! Quero um monitor maior.", [])).toBe(true);
  });
  it("com pedido errado, recusa o pedido que é o próprio produto da empresa: ele estaria certo", () => {
    const generic = { ...leadCase, request: "um computador novo", need: "uma estação de trabalho para edição" };
    expect(caseIsPlayable(generic, "Oi! Quero um computador novo.", [], "Computadores")).toBe(false);
    expect(caseIsPlayable({ ...generic, requestFits: true }, "Oi! Quero um computador novo.", [], "Computadores")).toBe(true);
    expect(caseIsPlayable({ ...generic, request: "um monitor novo" }, "Oi! Quero um monitor novo.", [], "Computadores")).toBe(true);
  });
  it("com pedido errado, recusa a necessidade que inclui o pedido: ele ajudaria", () => {
    expect(caseIsPlayable({ ...leadCase, need: "um computador com mais memória" }, opening, [])).toBe(false);
  });
  it("com pedido errado, recusa a abertura que pede outra coisa", () => {
    const monitor = { ...leadCase, request: "monitor maior", need: "um computador com vídeo dedicado" };
    expect(caseIsPlayable(monitor, "Oi, quero montar uma máquina nova.", [])).toBe(false);
    expect(caseIsPlayable(monitor, "Oi, quero um monitor maior.", [])).toBe(true);
  });
  it("reconhece o mesmo produto quando ele é uma sigla", () => {
    expect(caseIsPlayable({ ...leadCase, request: "um SSD externo", need: "um SSD interno rápido" }, "Oi, quero um SSD externo.", [])).toBe(false);
    expect(caseIsPlayable({ ...leadCase, request: "um SSD externo", need: "um PC com vídeo dedicado" }, "Oi, quero um SSD externo.", [])).toBe(true);
  });
  it("tira da fala a frase que repete o que a mesma mensagem já disse", () => {
    const said = "Uso um notebook com tela de 14 polegadas e placa de vídeo integrada.";
    expect(withoutRepetition(`${said} Tenho um notebook com tela de 14 polegadas e placa de vídeo integrada.`)).toBe(said);
    const different = "Uso um notebook antigo. Ele trava quando abro o jogo com os amigos.";
    expect(withoutRepetition(different)).toBe(different);
  });
  it("não mostra ao jogador o campo interno que a IA escreve dentro da fala", () => {
    expect(spokenText("question: O vendedor sugeriu parcelar.")).toBe("");
    expect(spokenText("Boa ideia! \"question\": o prazo")).toBe("Boa ideia!");
    expect(spokenText("Sempre erro question tag em inglês.")).toBe("Sempre erro question tag em inglês.");
  });
  it("tira o resto do objeto que a IA às vezes deixa no fim da fala, e mantém a pontuação de quem escreve", () => {
    for (const rest of ["`,", "\"}", "`", "\",", " \" }"]) expect(spokenText(`Isso me deixa receoso.${rest}`)).toBe("Isso me deixa receoso.");
    for (const text of ["Ele disse \"depois eu vejo\"", "Olha, é caro mesmo,", "Tá bom 😅", "Fica caro (e longe)"]) expect(spokenText(text)).toBe(text);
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
