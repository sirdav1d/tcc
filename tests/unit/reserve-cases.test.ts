import { describe, expect, it } from "vitest";
import { LEAD_DISC_PROFILES } from "@/constants/personas";
import { caseIsPlayable, includesText, normalizeExcerpt } from "@/helpers/game/lead-case";
import { negotiationIsPlayable } from "@/helpers/game/negotiation-case";
import { reserveLeadCase, reserveNegotiation } from "@/helpers/game/reserve-cases";

const seeds = Array.from({ length: 6 }, (_, index) => `seed-${index}`);
const markets = ["Computadores", "Clínica odontológica", "Treinamento de vendas B2B"];
const topics = {
  price: ["Preço", "Achei caro", "Não temos budget agora", "Valor acima do orçamento", "Tem mais barato"],
  delivery: ["Prazo de entrega", "Prazo", "Demora para chegar", "Entrega atrasada"],
  trust: ["Falta de confiança", "Qualidade", "Garantia", "Medo de não funcionar", "Não conheço a empresa"],
  opinion: ["Preciso pensar", "Precisa falar com o sócio", "Aprovação da diretoria", "Não decide sozinho"],
};
const others = ["Já tem fornecedor de confiança", "Já usamos uma planilha e funciona", "Não enxerga valor no produto", "Falta de tempo", "Medo do procedimento", "Já treinamos internamente", "Já tenho fornecedor", "Prazo de contrato", "Não vejo valor", "Dificuldade de configurar",
  "Meus funcionários não têm tempo", "Tenho receio da IA avaliar errado", "Meu time não vai aderir a mais uma ferramenta"];

const input = { seed: "s", disc: "S" as const, market: "Computadores", price: 1500, recentOpenings: [] as string[] };
const reasonOf = (objection: string) => reserveNegotiation({ ...input, objection }).negotiation.reason;

describe("caso reserva da negociação", () => {
  it.each([...Object.values(topics).flat(), ...others])("sempre pode ser jogado, em qualquer perfil: %s", (objection) => {
    for (const disc of LEAD_DISC_PROFILES) for (const seed of seeds) {
      const { negotiation, openingText } = reserveNegotiation({ ...input, seed, disc, objection });
      expect(negotiationIsPlayable(negotiation, openingText, [])).toBe(true);
      expect(negotiation).toMatchObject({ objection, fictional: true, offer: { price: 1500 } });
    }
  });
  it.each(["Preço", "Prazo de entrega", "Qualidade", "Preciso pensar", "Falta de tempo"])("a oferta traz pagamento e entrega, e nenhuma condição repete o que já está nela: %s", (objection) => {
    for (const seed of seeds) {
      const { offer, conditions } = reserveNegotiation({ ...input, seed, objection }).negotiation;
      const terms = [offer.payment, offer.delivery].map((term) => normalizeExcerpt(term ?? ""));
      for (const term of terms) expect(term).not.toBe("");
      // The number of days or instalments is what the lead complains about, so no condition may offer the same one.
      const figures = new Set(terms.flatMap((term) => term.match(/\d+ (?:vezes|dias)/g) ?? []));
      for (const { text } of conditions) for (const figure of text.match(/\d+ (?:vezes|dias)/g) ?? []) if (!/devolu/i.test(text)) expect(figures).not.toContain(figure);
    }
  });
  it("na objeção de prazo a lead reclama do número escrito na oferta", () => {
    for (const disc of LEAD_DISC_PROFILES) {
      const { negotiation, openingText } = reserveNegotiation({ ...input, disc, objection: "Prazo de entrega" });
      expect(negotiation.offer.delivery).toContain(openingText.match(/\d+/)?.[0]);
    }
  });
  it("na objeção de preço a lead reclama das parcelas escritas na oferta", () => {
    for (const disc of LEAD_DISC_PROFILES) {
      const { negotiation, openingText } = reserveNegotiation({ ...input, disc, objection: "Preço" });
      expect(negotiation.offer.payment).toContain(openingText.match(/\d+ vezes/)?.[0]);
    }
  });
  it("o motivo escondido é o do assunto da objeção", () => {
    const reasons = Object.values(topics).map((objections) => new Set(objections.map(reasonOf)));
    expect(reasons.map((found) => found.size)).toEqual([1, 1, 1, 1]);
    expect(new Set(reasons.flatMap((found) => [...found])).size).toBe(4);
  });
  it.each([["Preço", true], ["Prazo de entrega", true], ["Qualidade", false], ["Preciso pensar", false], ["Falta de tempo", false]])("registra se a objeção já era o motivo: %s", (objection, literal) => {
    for (const seed of seeds) expect(reserveNegotiation({ ...input, seed, objection }).negotiation.literal).toBe(literal);
  });
  it.each(others)("uma objeção de outro assunto não recebe o motivo de um assunto conhecido, e é dita na abertura: %s", (objection) => {
    expect(Object.values(topics).map(([first]) => reasonOf(first))).not.toContain(reasonOf(objection));
    for (const disc of LEAD_DISC_PROFILES) expect(includesText(reserveNegotiation({ ...input, disc, objection }).openingText, objection)).toBe(true);
  });
  it.each(["Preço", "Prazo de entrega", "Qualidade", "Preciso pensar", "Falta de tempo"])("cada perfil fala e se despede do seu jeito: %s", (objection) => {
    const cases = LEAD_DISC_PROFILES.map((disc) => reserveNegotiation({ ...input, disc, objection }));
    for (const said of [cases.map((item) => item.openingText), cases.map((item) => item.negotiation.closing.won), cases.map((item) => item.negotiation.closing.lost)]) expect(new Set(said).size).toBe(4);
  });
  it("traz três ideias para cada etapa", () => {
    for (const seed of seeds) for (const lines of Object.values(reserveNegotiation({ ...input, seed, objection: "Preço" }).negotiation.hints)) expect(new Set(lines.split("\n")).size).toBe(3);
  });
  it("tem preço mesmo quando a empresa não informou o ticket médio", () =>
    expect(reserveNegotiation({ ...input, objection: "Preço", price: null }).negotiation.offer.price).toBeGreaterThan(0));
  it.each(["Preço", "Falta de tempo"])("não repete a abertura recente, e responde mesmo quando todas já foram usadas: %s", (objection) => {
    const first = reserveNegotiation({ ...input, objection }).openingText;
    const second = reserveNegotiation({ ...input, objection, recentOpenings: [first] });
    expect(second.openingText).not.toBe(first);
    expect(negotiationIsPlayable(second.negotiation, second.openingText, [first])).toBe(true);
    const used = [first];
    for (let turn = 0; turn < 3; turn += 1) used.push(reserveNegotiation({ ...input, objection, recentOpenings: [...used] }).openingText);
    expect(used.every(Boolean)).toBe(true);
  });
});

describe("caso reserva do diagnóstico", () => {
  it.each(markets)("sempre pode ser jogado, em qualquer perfil: %s", (market) => {
    for (const disc of LEAD_DISC_PROFILES) for (const seed of seeds) {
      const { leadCase, openingText } = reserveLeadCase({ seed, disc, pain: "Perder tempo com retrabalho", market, recentOpenings: [] });
      expect(caseIsPlayable(leadCase, openingText, [], market)).toBe(true);
      expect(includesText(leadCase.complaint, "Perder tempo com retrabalho")).toBe(true);
    }
  });
  it("cada perfil pede do seu jeito, e a abertura recente não se repete", () => {
    const lead = { seed: "s", pain: "Retrabalho", market: "Computadores" };
    const openings = LEAD_DISC_PROFILES.map((disc) => reserveLeadCase({ ...lead, disc, recentOpenings: [] }).openingText);
    expect(new Set(openings).size).toBe(4);
    LEAD_DISC_PROFILES.forEach((disc, index) => expect(reserveLeadCase({ ...lead, disc, recentOpenings: [openings[index]] }).openingText).not.toBe(openings[index]));
  });
});
