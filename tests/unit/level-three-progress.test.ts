import { describe, expect, it } from "vitest";
import { buildNegotiationPanel, buildOfferMessage, negotiationLossRule, negotiationNotices, offerPending, visibleNegotiation } from "@/helpers/game/level-three-progress";
import { buildAttempt, buildSaleAttempt } from "./support/attempt";
import { buildAttemptNegotiation, finishedNegotiation } from "./support/attempt-negotiation";

const active = buildAttemptNegotiation();
const reasonKnown = buildAttemptNegotiation({
  stages: [{ id: "acknowledge", done: true }, { id: "reason", done: true }, { id: "answer", done: false }],
});

describe("level three negotiation panel", () => {
  it("mostra proposta, condições e etapas, com a pronta marcada", () => {
    const panel = buildNegotiationPanel(buildAttemptNegotiation({ stages: [{ id: "acknowledge", done: true }, { id: "reason", done: false }, { id: "answer", done: false }] }), "simulation");
    expect(panel.stages.map((stage) => [stage.id, stage.done])).toEqual([["acknowledge", true], ["reason", false], ["answer", false]]);
  });

  it("troca a ideia do caso pela da conversa e some na etapa da resposta, no desafio e depois do fim", () => {
    expect(buildNegotiationPanel(active, "simulation").ideas).toEqual([active.hint]);
    expect(buildNegotiationPanel(active, "simulation", ["E o que houve?"]).ideas).toEqual(["E o que houve?"]);
    expect(buildNegotiationPanel(reasonKnown, "simulation", ["E o que houve?"])).toMatchObject({ ideas: [], answering: true });
    expect(buildNegotiationPanel(active, "boss", ["E o que houve?"]).ideas).toEqual([]);
    const ended = buildAttemptNegotiation({ ...active, result: finishedNegotiation });
    expect(buildNegotiationPanel(ended, "simulation", ["E o que houve?"])).toMatchObject({ ideas: [], answering: false });
  });

  it("não usa uma ideia vazia da última resposta no lugar da escrita com o caso", () => {
    expect(buildNegotiationPanel(active, "simulation", []).ideas).toEqual([active.hint]);
  });

  it("mostra cada linha do caso como uma ideia, para o vendedor poder trocar", () => {
    expect(buildNegotiationPanel(buildAttemptNegotiation({ hint: "O que pesou mais?\ncomo foi da outra vez?" }), "simulation").ideas).toEqual(["O que pesou mais?", "Como foi da outra vez?"]);
  });

  it("não mostra ideia quando o caso não tem dica", () => {
    expect(buildNegotiationPanel(buildAttemptNegotiation({ hint: null }), "simulation").ideas).toEqual([]);
  });
});

describe("level three notices", () => {
  it("o aviso volta ao recarregar e some quando o servidor o tira", () => {
    const attempt = buildAttempt({ levelId: 3, negotiation: buildAttemptNegotiation({ notice: "A empresa não oferece isto." }) });
    expect(negotiationNotices(attempt)).toEqual(["A empresa não oferece isto."]);
    expect(negotiationNotices({ ...attempt, negotiation: buildAttemptNegotiation({ notice: null }) })).toEqual([]);
  });

  it("não mostra aviso depois que a partida acabou", () => {
    const attempt = buildAttempt({ levelId: 3, status: "game_over", negotiation: buildAttemptNegotiation({ notice: "A empresa não oferece isto." }) });
    expect(negotiationNotices(attempt)).toEqual([]);
  });

  it("no Nível 4, só o momento da proposta tem os avisos da negociação", () => {
    const negotiation = buildAttemptNegotiation({ notice: "Aviso." });
    expect(negotiationNotices(buildSaleAttempt("offer", null, { negotiation }))).toEqual(["Aviso."]);
    expect(negotiationNotices(buildSaleAttempt("offer", null, { negotiation, status: "game_over" }))).toEqual([]);
    expect(negotiationNotices(buildSaleAttempt("problem"))).toBeNull();
  });

  it("não mostra aviso de outro nível", () => {
    expect(negotiationNotices(buildAttempt({ levelId: 2, negotiation: buildAttemptNegotiation({ notice: "Aviso." }) }))).toBeNull();
  });
});

describe("level three visible case", () => {
  it("esconde a proposta antes de o lead abrir a conversa", () => {
    expect(visibleNegotiation(buildAttempt({ levelId: 3, messages: [], negotiation: active }))).toBeNull();
    expect(visibleNegotiation(buildAttempt({ levelId: 3, messages: [{ id: "opening", role: "assistant", content: "Achei caro." }], negotiation: active }))).toBe(active);
  });
});

describe("level three loss rule", () => {
  const messages = [{ id: "opening", role: "assistant" as const, content: "Achei caro." }];
  const lost = (phase: "simulation" | "boss", mistakes: NonNullable<typeof finishedNegotiation>["mistakes"], terminationReason: "time_expired" | null = null) =>
    buildAttempt({
      levelId: 3, phase, status: "game_over", terminationReason, messages,
      lead: { name: "Bianca Souza", role: null, disc: null },
      negotiation: buildAttemptNegotiation({ result: { ...finishedNegotiation, mistakes } }),
    });

  it("explica a derrota por erro grave só no desafio, quando o tempo não acabou", () => {
    const mistakes = [{ kind: "early-discount" as const, quote: "Consigo 5% se fechar hoje." }];
    const challenge = negotiationLossRule(lost("boss", mistakes));
    expect(challenge).not.toBeNull();
    expect(challenge).not.toBe(negotiationLossRule(lost("simulation", mistakes)));
  });

  it("na simulação, o erro grave não explica a derrota e as dez mensagens explicam", () => {
    const rule = negotiationLossRule(lost("simulation", [{ kind: "confrontation", quote: "Isso não faz sentido." }]));
    expect(rule).toContain("Bianca");
    expect(rule).toBe(negotiationLossRule(lost("boss", [{ kind: "promise", quote: "Garantia de 5 anos." }])));
    expect(rule).not.toBe(negotiationLossRule(lost("boss", [{ kind: "confrontation", quote: "Isso não faz sentido." }])));
  });

  it("não culpa a negociação quando o lead já estava convencido", () => {
    const attempt = lost("simulation", []);
    const stages = (["acknowledge", "reason", "answer"] as const).map((id) => ({ id, done: true }));
    expect(negotiationLossRule({ ...attempt, negotiation: { ...attempt.negotiation!, stages } })).toBeNull();
  });

  it("não repete a regra quando o tempo acabou ou a partida nem terminou", () => {
    expect(negotiationLossRule(lost("boss", [], "time_expired"))).toBeNull();
    expect(negotiationLossRule(buildAttempt({ levelId: 3, status: "active", negotiation: active }))).toBeNull();
  });
});

describe("level three offer message", () => {
  const seller = { name: "David Souza", company: "Cernify" };
  const objection = { id: "opening", role: "assistant" as const, content: "Achei caro." };

  it("escreve a proposta do caso com o nome do lead e do vendedor", () => {
    const message = buildOfferMessage({ leadName: "Bianca Souza", seller, offer: { product: "Notebook para edição", price: 1500 } });
    for (const part of ["Bianca", "David", "Cernify", "proposta de notebook para edição", "1.500,00"]) expect(message).toContain(part);
  });

  it("leva o pagamento e a entrega, um item por linha", () => {
    const offer = { product: "notebook para edição", price: 1500, payment: "em até 3 vezes no cartão", delivery: "em até 15 dias úteis" };
    const lines = buildOfferMessage({ leadName: "Bianca", seller, offer }).split("\n");
    const lineOf = (text: string) => lines.findIndex((line) => line.includes(text));
    const positions = ["notebook para edição", "1.500,00", offer.payment, offer.delivery].map(lineOf);
    expect(positions).not.toContain(-1);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("um termo que o caso não tem não ganha linha", () => {
    const offer = { product: "notebook para edição", price: 1500 };
    const count = (terms: object) => buildOfferMessage({ leadName: "Bianca", seller, offer: { ...offer, ...terms } }).split("\n").length;
    const bare = count({});
    expect(count({ delivery: "em até 15 dias úteis" })).toBe(bare + 1);
    expect(count({ payment: "em até 3 vezes no cartão", delivery: "em até 15 dias úteis" })).toBe(bare + 2);
    expect(buildOfferMessage({ leadName: "Bianca", seller, offer })).not.toMatch(/undefined|null/);
  });

  it("no meio da conversa, chama o lead pelo nome e não se apresenta de novo", () => {
    const offer = { product: "notebook para edição", price: 1500 };
    const message = buildOfferMessage({ leadName: "Bianca Souza", seller, offer, midConversation: true });
    for (const part of ["Bianca", "proposta de notebook para edição", "1.500,00"]) expect(message).toContain(part);
    expect(message).not.toMatch(/David|Cernify|Souza/);
    expect(buildOfferMessage({ offer, midConversation: true })).not.toMatch(/undefined|null|^,/);
  });

  it("não repete a palavra quando o produto do caso já é uma proposta", () => {
    const message = buildOfferMessage({ leadName: "Bianca", seller, offer: { product: "Proposta de computadores", price: 1200 } });
    expect(message.match(/proposta/gi)).toHaveLength(1);
    expect(message).toContain("computadores");
  });

  it("espera o envio até a primeira mensagem do vendedor ou o fim da tentativa, só no Nível 3", () => {
    const opened = buildAttempt({ levelId: 3, messages: [objection] });
    expect(offerPending(buildAttempt({ levelId: 3, messages: [] }))).toBe(true);
    expect(offerPending(opened)).toBe(true);
    expect(offerPending({ ...opened, messages: [objection, { id: "u", role: "user", content: "Entendo." }] })).toBe(false);
    expect(offerPending({ ...opened, status: "game_over" })).toBe(false);
    expect(offerPending({ ...opened, levelId: 2 })).toBe(false);
  });
});
