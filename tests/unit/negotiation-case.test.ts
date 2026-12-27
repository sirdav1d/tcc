import { describe, expect, it } from "vitest";
import { caseIdeas, conditionKind, drawConditions, drawOfferPrice, hintIsFair, negotiationIsPlayable, unreadConditions } from "@/helpers/game/negotiation-case";
import { negotiation, negotiationOpening } from "./support/negotiation";
import type { NegotiationCase } from "@/types/pedagogy";

const playable = (over: Partial<NegotiationCase> = {}, opening = negotiationOpening, recent: string[] = []) =>
  negotiationIsPlayable({ ...negotiation, ...over }, opening, recent);

describe("caso da negociação", () => {
  it("aceita o caso completo", () => expect(playable()).toBe(true));
  it.each<[string, Partial<NegotiationCase>]>([
    ["duas condições", { conditions: negotiation.conditions.slice(0, 2) }],
    ["condições repetidas", { conditions: [0, 1, 1].map((at, index) => ({ ...negotiation.conditions[at], id: `c${index + 1}` })) }],
    ["condição com texto interno da IA", { conditions: negotiation.conditions.map((item) => ({ ...item, text: `/${item.id}: ${item.text}` })) }],
    ["resposta que não está na lista", { answerId: "c9" }],
    ["sinal que já conta o motivo", { sign: "Meu último notebook quebrou em um ano, tenho medo de gastar." }],
    ["rotina que já conta o motivo", { routine: "Meu último notebook quebrou em um ano e tenho medo de gastar." }],
    ["motivo que pede uma condição", { reason: "Preciso de garantia estendida, senão quebra e trava a operação." }],
    ["despedida com pergunta", { closing: { ...negotiation.closing, lost: "Posso pensar?" } }],
  ])("recusa %s", (_, over) => expect(playable(over)).toBe(false));
  it("quando a objeção é o próprio motivo, a ideia pode falar do mesmo assunto", () => {
    const hint = "Seu último notebook quebrou?";
    expect(hintIsFair(hint, negotiation)).toBe(false);
    expect(hintIsFair(hint, { ...negotiation, literal: true })).toBe(true);
  });
  it("recusa abertura longa, repetida ou que conta o motivo", () => {
    expect(playable({}, "palavra ".repeat(21))).toBe(false);
    expect(playable({}, negotiationOpening, ["ACHEI CARO"])).toBe(false);
    expect(playable({}, "Achei caro, meu último notebook quebrou.")).toBe(false);
    expect(playable({ literal: true, objection: "Não temos verba agora", reason: "Não temos verba agora." }, "Não temos verba agora")).toBe(false);
  });
  it("citar o que está na proposta não entrega o motivo, porque o vendedor já leu", () => {
    const reason = "Meu último pedido atrasou 15 dias úteis e perdi um trabalho.";
    const opening = "15 dias úteis é muito tempo para mim.";
    expect(playable({ reason }, opening)).toBe(false);
    expect(playable({ reason, offer: { ...negotiation.offer, delivery: "em até 15 dias úteis" } }, opening)).toBe(true);
  });
  it.each(["Seria possível dividir em mais vezes?", "Gostaria de saber se dá para dividir mais.", "Tem como entregar antes"])("recusa abertura que pede em vez de reclamar: %s", (opening) => expect(playable({}, opening)).toBe(false));
  it("recusa abertura que conta o sinal", () => expect(playable({}, "Já me dei mal comprando computador antes.")).toBe(false));
});

describe("ideias do caso", () => {
  const seeds = Array.from({ length: 10 }, (_, index) => `partida-${index}`);
  const withOffer = { ...negotiation, reason: "Mudei de casa este mês.", offer: { ...negotiation.offer, delivery: "em até 10 dias úteis" } };
  it.each(["Preço", "Prazo de entrega", "Qualidade", "Preciso pensar", "Falta de tempo"])("dá três ideias diferentes por etapa e muda de uma partida para outra: %s", (objection) => {
    const drawn = seeds.map((seed) => caseIdeas({ ...withOffer, objection }, seed));
    for (const hints of drawn) for (const lines of Object.values(hints)) {
      expect(new Set(lines.split("\n")).size).toBe(3);
      expect(lines).not.toMatch(/[{}]/);
    }
    expect(new Set(drawn.map((hints) => hints.acknowledge)).size).toBeGreaterThan(1);
  });
  it("cita o valor e o prazo da proposta, e não inventa um prazo que ela não traz", () => {
    const all = (own: typeof withOffer, objection: string) => seeds.map((seed) => caseIdeas({ ...own, objection }, seed).acknowledge).join("\n");
    expect(all(withOffer, "Preço")).toContain("R$\u00a01.500");
    expect(all(withOffer, "Prazo de entrega")).toContain("10 dias úteis");
    expect(all({ ...withOffer, offer: { ...withOffer.offer, delivery: "a combinar" } }, "Prazo de entrega")).not.toMatch(/\d|a combinar/);
  });
  it("deixa de fora a ideia que toca no motivo escondido", () => {
    const reason = "Na última entrega tive dor de cabeça e fiquei na mão.";
    const reasons = (own: string) => seeds.map((seed) => caseIdeas({ ...withOffer, objection: "Prazo de entrega", reason: own }, seed).reason).join("\n");
    expect(reasons(withOffer.reason)).toContain("dor de cabeça");
    expect(reasons(reason)).not.toContain("dor de cabeça");
  });
});

describe("sorteios da negociação", () => {
  it("sorteia o preço a até 30% do ticket médio e sempre igual para a mesma partida", () => {
    const prices = Array.from({ length: 40 }, (_, index) => drawOfferPrice({ seed: `s${index}`, averageTicket: 1500 })!);
    expect(Math.min(...prices)).toBeGreaterThanOrEqual(1050);
    expect(Math.max(...prices)).toBeLessThanOrEqual(1950);
    expect(new Set(prices).size).toBeGreaterThan(5);
    expect(drawOfferPrice({ seed: "s1", averageTicket: 1500 })).toBe(prices[1]);
    expect(drawOfferPrice({ seed: "s1", averageTicket: 0 })).toBeNull();
  });
  const draw = (registered: string[], { wins = 0, objection = "Preço", literal = false } = {}) =>
    drawConditions({ seed: `partida-${wins}`, journey: { id: "j", consecutiveSimulationWins: wins }, registered, objection, literal });
  const answerOf = (drawn: NonNullable<ReturnType<typeof draw>>) => drawn.conditions.find(({ id }) => id === drawn.preferredId)!.text;

  it("usa as condições cadastradas a partir de três, com a sorteada entre elas", () => {
    const registered = ["A um", "B dois", "C três", "D quatro", "E cinco"];
    expect(draw(registered.slice(0, 2))).toBeNull();
    const answers = registered.map((_, wins) => {
      const drawn = draw(registered, { wins })!;
      expect(drawn.conditions.map((item) => item.id)).toEqual(["c1", "c2", "c3", "c4"]);
      return answerOf(drawn);
    });
    expect(new Set(answers).size).toBe(5);
  });

  describe("margem para negociar com condições cadastradas", () => {
    const registered = ["garantia de 90 dias", "parcelamento em até 10x sem juros", "entrega em até 48 horas"];
    const wins = [0, 1, 2, 3];

    it("a proposta sai com termos piores do que os cadastrados, que ficam todos com o vendedor", () => {
      const drawn = draw(registered, { objection: "Prazo de entrega" })!;
      expect(drawn.payment).toContain("3 vezes");
      expect(drawn.delivery).toContain("7 dias úteis");
      expect(unreadConditions(drawn.conditions, { price: 1500, payment: drawn.payment, delivery: drawn.delivery })).toHaveLength(3);
    });
    it.each([["entrega em 24h", 7], ["Entrega em até 5 dias úteis", 10], ["entrega em 10 dias", 20], ["entrega em 2 semanas", 30], ["entrega em 45 dias", 70], ["frete grátis", 10]])("%s sai como %d dias úteis", (text, days) =>
      expect(draw([text, "garantia de 1 ano", "troca em 7 dias"])!.delivery).toContain(`${days} dias úteis`));
    it.each([["12x sem juros", "3 vezes"], ["4 vezes no cartão", "2 vezes"], ["3x sem juros", "à vista"], ["5% de desconto no Pix", "à vista"]])("%s sai como %s", (text, start) =>
      expect(draw([text, "garantia de 1 ano", "troca em 7 dias"])!.payment).toContain(start));
    it("o assunto que a empresa não cadastrou fica fora da proposta", () => {
      const { payment, delivery } = draw(["garantia de 1 ano", "troca com frete grátis", "suporte por WhatsApp"])!;
      expect([payment, delivery]).toEqual([undefined, undefined]);
    });
    it("a objeção verdadeira é resolvida por uma condição do mesmo assunto, e a que esconde outra coisa, por uma de outro", () => {
      for (const at of wins) {
        expect(answerOf(draw(registered, { wins: at, objection: "Prazo de entrega", literal: true })!)).toBe("entrega em até 48 horas");
        expect(answerOf(draw(registered, { wins: at, objection: "Preço", literal: true })!)).toBe("parcelamento em até 10x sem juros");
        expect(answerOf(draw(registered, { wins: at, objection: "Prazo de entrega" })!)).not.toBe("entrega em até 48 horas");
      }
    });
    it("prazo nunca esconde o jeito de pagar, que não tem nada a ver com ele", () => {
      for (const at of wins) expect(answerOf(draw(registered, { wins: at, objection: "Prazo de entrega" })!)).toBe("garantia de 90 dias");
    });
    it("duas condições do mesmo tipo não disputam a resposta", () => {
      const drawn = draw(["garantia de 90 dias", "garantia estendida de 1 ano", "12x sem juros", "troca em 7 dias", "entrega em 48 horas"], { objection: "Prazo de entrega" })!;
      const kinds = drawn.conditions.map(({ text }) => conditionKind(text));
      expect(kinds.filter((kind) => kind === conditionKind(answerOf(drawn)))).toHaveLength(1);
    });
    it.each([["garantia de 90 dias", "warranty"], ["troca em 7 dias", "exchange"], ["devolução do valor em 30 dias", "exchange"], ["suporte por WhatsApp", "support"], ["10x sem juros", "instalments"], ["5% de desconto no Pix", "discount"],
      ["entrega em até 48 horas", "delivery"], ["frete grátis", "other"], ["instalação grátis", "other"]])("%s é do tipo %s", (text, kind) => expect(conditionKind(text)).toBe(kind));
    it("toda história escrita pode ser jogada, com qualquer objeção e nos dois casos", () => {
      const all = ["garantia de 90 dias", "troca em 7 dias", "suporte por WhatsApp", "10x sem juros", "5% de desconto no Pix", "entrega em até 48 horas"];
      const openings = { "Preço": "R$ 1.500 tá pesado pra mim.", "Prazo de entrega": "7 dias úteis é muito.", "Falta de confiança": "Ainda não sei se dá para confiar.", "Preciso pensar": "Não decido na hora.", "Falta de tempo": "Estou sem tempo para isso." };
      const seen = new Set<string>();
      const refused = new Set<string>();
      for (const [objection, opening] of Object.entries(openings)) for (const literal of [true, false]) for (let at = 0; at < 60; at += 1) {
        const drawn = drawConditions({ seed: `historia-${at}`, journey: { id: `j${at}`, consecutiveSimulationWins: at }, registered: all, objection, literal })!;
        const own = { ...negotiation, ...drawn.story!, objection, literal: drawn.literal, conditions: drawn.conditions, answerId: drawn.preferredId, offer: { product: "notebook", price: 1500, payment: drawn.payment, delivery: drawn.delivery } };
        seen.add(drawn.story!.reason);
        expect(own.reason).not.toMatch(/[{}]/);
        if (!negotiationIsPlayable(own, opening, [])) refused.add(`${objection} | ${own.sign} | ${own.reason}`);
      }
      expect([...refused]).toEqual([]);
      expect(seen.size).toBeGreaterThan(20);
    });
    it("sem condição do assunto da objeção, ela passa a esconder outro motivo", () => {
      expect(draw(["garantia de 1 ano", "troca em 7 dias", "suporte por WhatsApp"], { objection: "Prazo de entrega", literal: true })!.literal).toBe(false);
      expect(draw(registered, { objection: "Prazo de entrega", literal: true })!.literal).toBe(true);
    });
  });
});
