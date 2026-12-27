import { describe, expect, it } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { NEGOTIATION_STORIES, STORY_BRIDGES } from "@/constants/negotiation-stories";
import { STAGE_QUESTIONS } from "@/constants/pedagogy";
import { COMPANY_STORIES, FICTIONAL_CONDITIONS, PAST_DELAY_STORY, PROBLEM_FACTS } from "@/constants/opportunity-stories";
import { purchaseFacts } from "@/helpers/ai/level-one-prompts";
import { revealedIcpFacts, validatedDisclosureFactIds } from "@/helpers/game/icp-evidence";
import { completedStages, stemsOf, tellsFact, plainProblem } from "@/helpers/game/lead-case";
import { askedStages } from "@/helpers/game/seller-question";
import { conditionKind, negotiationIsPlayable, objectionTopic } from "@/helpers/game/negotiation-case";
import { figuresOf } from "@/helpers/game/negotiation-turn";
import { buildSaleSkeleton, withVoice } from "@/helpers/game/opportunity-case";
import { deniesPurchase } from "@/helpers/game/opportunity-record";
import type { IcpCriteria, TenantConfig, UserJourney } from "@/types/domain";
import type { PedagogyScenario, SaleSkeleton, SaleVoice } from "@/types/pedagogy";

const ownerConditions = ["garantia de 90 dias", "parcelamento em até 10x sem juros", "entrega em até 48 horas"];
const ownerConfig: TenantConfig = {
  ...demoTenantConfig, market: "Computadores", averageTicket: 1500, commonObjections: ["Preço", "Prazo de entrega"], offerConditions: ownerConditions,
  productPainPoints: ["Não consegue rodar jogos em alta resolução", "Não consegue trabalhar em alta performance"],
  icpCriteria: { segments: ["B2B", "B2C"], size: null, redFlags: ["Revenda ou distribuidor buscando preço de atacado", "Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas"] },
};
const saleJourney = (id: string, wins: number) => ({ id, consecutiveSimulationWins: wins, recoveryWinsNeeded: 0 }) as UserJourney;

const SEEDS = Array.from({ length: 60 }, (_, index) => index);
const build = (at: number, config: Partial<TenantConfig> = {}, over: Partial<Parameters<typeof buildSaleSkeleton>[0]> = {}) =>
  buildSaleSkeleton({ seed: `venda-${at}`, levelId: 4, phase: "simulation", journey: saleJourney(`jornada-${at}`, at % 7), tenantConfig: { ...ownerConfig, ...config }, ...over });
const daysOf = (text = "") => figuresOf(text)[0].amount / 24;
const answerOf = ({ negotiation }: SaleSkeleton) => negotiation.conditions.find(({ id }) => id === negotiation.answerId)!.text;
const fitting = (skeleton: SaleSkeleton) => skeleton.icp.failing === null;
const withFlags = (redFlags: string[], segments: IcpCriteria["segments"] = ["B2C"]): Partial<TenantConfig> => ({ icpCriteria: { segments, size: null, redFlags } });

// What the lead receives to answer the first red flag.
const toldAbout = (icp: SaleSkeleton["icp"]) => revealedIcpFacts({ id: "partida", icp } as PedagogyScenario & { icp: typeof icp }, ["red-flag:0"], 1_500).redFlags[0];

// What every case must keep, whatever the company registered.
function expectOneStory(skeleton: SaleSkeleton) {
  const { facts, negotiation, leadCase, icp } = skeleton;
  const topic = objectionTopic(negotiation.objection);
  const kind = conditionKind(answerOf(skeleton));
  const label = `${negotiation.objection} | ${answerOf(skeleton)} | ${negotiation.reason} | ${JSON.stringify(facts)} | ${JSON.stringify(negotiation.offer)}`;
  expect(facts.budget, label).toBeGreaterThan(0);
  expect(facts.deadlineDays, label).toBeGreaterThan(0);
  expect(facts.decider, label).not.toBe("");
  if (icp.failing === null) {
    const ratio = negotiation.offer.price / facts.budget;
    if (topic === "price") {
      expect(ratio, label).toBeGreaterThanOrEqual(1.05);
      expect(ratio, label).toBeLessThanOrEqual(1.15);
    } else expect(ratio, label).toBeLessThanOrEqual(1);
    if (topic === "delivery") expect(daysOf(negotiation.offer.delivery), label).toBeGreaterThan(facts.deadlineDays);
    else if (negotiation.offer.delivery) expect(daysOf(negotiation.offer.delivery), label).toBeLessThanOrEqual(facts.deadlineDays);
  }
  // Absent only when the company has a criterion whose limit cannot be read.
  if (icp.answers?.budget) expect(Number(icp.answers.budget.replace(/\D/g, "")), label).toBe(facts.budget);
  if (icp.answers?.delivery) expect(daysOf(icp.answers.delivery), label).toBeCloseTo(facts.deadlineDays, 5);
  expect(kind, label).not.toBe("other");
  expect(leadCase.clues.map(({ stage, decisive }) => [stage, decisive]), label).toEqual([["today", true], ["obstacle", true], ["impact", true]]);
  for (const [index, facts] of [PROBLEM_FACTS.obstacle, PROBLEM_FACTS.impact].entries()) expect(facts[kind as keyof typeof facts].map(({ fact }) => fact), label).toContain(leadCase.clues[index + 1].fact);
  for (const { fact } of leadCase.clues) expect(tellsFact(new Set(stemsOf(fact)), negotiation.reason), label).toBe(false);
  expect(negotiation.reason, label).not.toMatch(/[{}]/);
  for (const lines of Object.values(negotiation.hints)) expect(lines.split("\n").length, label).toBeGreaterThan(0);
}

describe("o caso inteiro, com as condições do dono", () => {
  it.each([4, 5] as const)("junta números, pistas e motivo em uma história só no Nível %d", (levelId) => {
    for (const at of SEEDS) for (const phase of ["simulation", "boss"] as const) {
      const skeleton = build(at, {}, { levelId, phase });
      expectOneStory(skeleton);
      expect(Object.keys(skeleton.icp.answers!)).toEqual(["budget", "delivery"]);
      expect(skeleton.negotiation.fictional).toBe(false);
      expect(skeleton.negotiation.conditions.map(({ text }) => text).toSorted()).toEqual(ownerConditions.toSorted());
    }
  });
  it("passa por todas as objeções e condições da empresa", () => {
    const drawn = SEEDS.map((at) => build(at));
    expect(new Set(drawn.map(({ negotiation }) => negotiation.objection)).size).toBe(2);
    expect(new Set(drawn.map(answerOf)).size).toBe(3);
    expect(new Set(drawn.map(({ negotiation }) => negotiation.literal)).size).toBe(2);
    expect(new Set(drawn.map(({ pain }) => pain)).size).toBe(2);
  });
  it("é sempre o mesmo para a mesma partida", () => expect(build(7)).toEqual(build(7)));
  it("com o lead no perfil, orçamento e prazo não batem nos impedimentos da empresa", () => {
    for (const at of SEEDS) {
      const { facts } = build(at, {}, { phase: "boss" });
      expect(facts.budget).toBeGreaterThan(800);
      expect(facts.deadlineDays).toBeGreaterThan(2);
    }
  });
  it("a entrega cadastrada chega a tempo quando é ela que responde", () => {
    const direct = SEEDS.map((at) => build(at, { commonObjections: ["Prazo de entrega"] })).filter((skeleton) => fitting(skeleton) && conditionKind(answerOf(skeleton)) === "delivery");
    expect(direct.length).toBeGreaterThan(0);
    for (const { facts } of direct) expect(facts.deadlineDays).toBeGreaterThan(2);
  });
  it.each<[string, Partial<TenantConfig>]>([
    ["entrega cadastrada demorada", { offerConditions: ["entrega em 15 dias", "garantia de 1 ano", "10x sem juros"] }],
    ["prazo que o impedimento empurra para longe", withFlags(["Entrega em menos de 10 dias"])],
  ])("sem uma data próxima, o motivo é um atraso antigo: %s", (_, config) => {
    const direct = SEEDS.map((at) => build(at, { ...config, commonObjections: ["Prazo de entrega"] }, { phase: "boss" })).filter((skeleton) => conditionKind(answerOf(skeleton)) === "delivery");
    expect(direct.length).toBeGreaterThan(0);
    for (const { negotiation } of direct) expect(negotiation).toMatchObject({ ...PAST_DELAY_STORY, literal: true });
  });
  it("quando a entrega chega a tempo, o motivo escondido é um atraso antigo, e não uma data que ela perde", () => {
    const hidden = SEEDS.map((at) => build(at, { commonObjections: ["Preço"] })).filter((skeleton) => conditionKind(answerOf(skeleton)) === "delivery");
    expect(hidden.length).toBeGreaterThan(0);
    expect(PAST_DELAY_STORY.reason).not.toContain("{data}");
    for (const { negotiation } of hidden) expect(negotiation).toMatchObject({ sign: PAST_DELAY_STORY.sign, reason: `${PAST_DELAY_STORY.reason} ${STORY_BRIDGES.price}`, literal: false });
  });
});

describe("o motivo combina com o que o lead já contou", () => {
  const segmented = (segment: "B2B" | "B2C") => SEEDS.map((at) => build(at, { ...withFlags([], [segment]), commonObjections: ["Preço"] })).filter(fitting);
  it("quem compra para uma empresa não fala das contas de casa", () => {
    const replaced = new Set(COMPANY_STORIES.keys());
    const company = segmented("B2B").filter(({ negotiation }) => conditionKind(negotiation.conditions.find(({ id }) => id === negotiation.answerId)!.text) === "instalments");
    expect(company.length).toBeGreaterThan(0);
    for (const { negotiation } of company) expect(replaced.has(negotiation.sign), negotiation.sign).toBe(false);
    expect(segmented("B2C").some(({ negotiation }) => replaced.has(negotiation.sign))).toBe(true);
  });
  it("com o problema ainda acontecendo, ninguém diz que o produto parou de vez, e a data do compromisso é a que o lead já deu", () => {
    const urgent = SEEDS.map((at) => build(at, { commonObjections: ["Prazo de entrega"] }, { phase: "boss" })).filter((skeleton) => conditionKind(answerOf(skeleton)) === "delivery");
    for (const { negotiation } of urgent) expect(negotiation.sign).not.toBe(NEGOTIATION_STORIES.delivery[1].sign);
    const dated = urgent.filter(({ negotiation }) => negotiation.sign === NEGOTIATION_STORIES.delivery[0].sign);
    expect(dated.length).toBeGreaterThan(0);
    for (const { negotiation, icp } of dated) expect(negotiation.reason).toContain(icp.answers!.delivery!);
  });
});

describe("lead fora do perfil", () => {
  const failingAt = (over: Partial<Parameters<typeof buildSaleSkeleton>[0]>) => (wins: number) =>
    !fitting(build(0, {}, { journey: saleJourney("jornada", wins), ...over }));
  it("aparece em uma de cada três vitórias da simulação do Nível 4", () => {
    for (const deck of [0, 1, 2]) expect([0, 1, 2].map((win) => failingAt({})(deck * 3 + win)).filter(Boolean)).toHaveLength(1);
  });
  it.each([[4, "boss"], [5, "simulation"], [5, "boss"]] as const)("nunca aparece no Nível %d em %s", (levelId, phase) => {
    for (const at of SEEDS) expect(fitting(build(at, {}, { levelId, phase }))).toBe(true);
  });
  it.each([
    ["Orçamento abaixo de R$ 800 por máquina", "budget", 800], ["Orçamento abaixo de R$ 5 mil", "budget", 5_000],
    ["Orçamento abaixo de 2k", "budget", 2_000], ["Orçamento menor que mil reais", "budget", 1_000], ["Orçamento abaixo de 1.5k por máquina", "budget", 1_500], ["Orçamento abaixo de 900 reais", "budget", 900],
    ["Orçamento abaixo de 800", "budget", 800], ["Verba menor que 5000", "budget", 5_000], ["Orçamento abaixo de 5.000 por máquina", "budget", 5_000],
    ["Quer pagar menos de R$ 800", "budget", 800], ["Só pode gastar até 900", "budget", 900], ["Precisa receber em menos de 24 horas", "deadlineDays", 1],
    ["Precisa de entrega em menos de 48 horas", "deadlineDays", 2], ["Precisa de entrega em menos de 2 semanas", "deadlineDays", 14],
  ] as const)("mostra o impedimento na resposta: %s", (flag, fact, limit) => {
    const drawn = SEEDS.map((at) => build(at, withFlags([flag], ["B2B", "B2C"])));
    const failing = drawn.filter((skeleton) => !fitting(skeleton));
    expect(failing.length).toBeGreaterThan(0);
    for (const { facts } of failing) expect(facts[fact]).toBeLessThan(limit);
    for (const { facts } of drawn.filter(fitting)) expect(facts[fact]).toBeGreaterThan(limit);
    for (const { icp } of drawn) {
      expect(Object.keys(icp.answers!)).toEqual(["budget", "delivery"]);
      expect(toldAbout(icp)?.answer).toBe(icp.answers![fact === "budget" ? "budget" : "delivery"]);
    }
    drawn.forEach(expectOneStory);
  });
  it.each([["Orçamento acima de R$ 2.000", "budget", 2_000], ["Prazo de entrega maior que 60 dias", "deadlineDays", 60]] as const)("entende o limite para cima: %s", (flag, fact, limit) => {
    for (const at of SEEDS) {
      const skeleton = build(at, withFlags([flag], ["B2B", "B2C"]));
      if (fitting(skeleton)) expect(skeleton.facts[fact]).toBeLessThan(limit);
      else expect(skeleton.facts[fact]).toBeGreaterThan(limit);
    }
  });
});

// A number taken from the case would deny a criterion the server cannot read, and the right decision would lose the match.
describe("impedimento sem um limite que o servidor saiba ler", () => {
  const withoutNumber = [
    ["Sem orçamento definido", "budget"], ["Orçamento não aprovado", "budget"], ["Não tem um orçamento fechado", "budget"], ["Pede desconto no preço", "budget"], ["Quer pagar só no boleto", "budget"],
    ["Precisa de entrega no mesmo dia", "delivery"], ["Prazo de entrega urgente", "delivery"], ["Entrega em área rural", "delivery"], ["Só pode receber aos sábados", "delivery"],
  ] as const;
  const unreadable = [
    ["Orçamento abaixo de 1 milhão", "budget"], ["Orçamento menor que mil e quinhentos reais", "budget"],
    ["Pede desconto maior que 20% no preço", "budget"], ["Pede desconto acima de R$ 200 no preço", "budget"], ["Pede 20% de desconto no preço", "budget"], ["Quer parcelar o valor em mais de 12 vezes", "budget"], ["Quer preço para mais de 2 mil unidades", "budget"],
    ["Orçamento abaixo de oitocentos reais", "budget"], ["Orçamento para mais de 5.000 unidades", "budget"], ["Verba para menos de 3 pessoas", "budget"], ["Compra 3 no preço de 2", "budget"], ["Quer pagar o valor em até 12x", "budget"],
    ["Quer pagar em mais de 12 vezes", "budget"], ["Quer pagar em até 12", "budget"], ["Quer pagar depois de 30 dias", "budget"],
    ["Prazo de entrega maior que uma semana", "delivery"], ["Entrega em menos de duas semanas", "delivery"], ["Exige garantia de 2 anos e entrega grátis", "delivery"],
  ] as const;
  const other = { budget: "delivery", delivery: "budget" } as const;
  const drawnWith = (redFlags: string[]) => SEEDS.map((at) => build(at, withFlags(redFlags, ["B2B", "B2C"])));
  const expectSameOffer = (drawn: SaleSkeleton[]) => {
    expect(new Set(drawn.map(fitting)).size).toBe(2);
    expect(drawn.map(({ negotiation }) => negotiation.offer)).toEqual(drawnWith([]).map(({ negotiation }) => negotiation.offer));
    drawn.forEach(expectOneStory);
  };
  it.each(unreadable)("com um número que não dá para ler, deixa a resposta com o lead e não mexe na proposta: %s", (flag, kind) => {
    const drawn = drawnWith([flag]);
    expectSameOffer(drawn);
    for (const skeleton of drawn) {
      expect(Object.keys(skeleton.icp.answers!)).toEqual([other[kind]]);
      expect(toldAbout(skeleton.icp)).toEqual({ factId: "red-flag:0", text: flag, present: !fitting(skeleton) });
    }
  });
  it.each(withoutNumber)("sem número nenhum, só o lead a quem ele não se aplica recebe o número do caso: %s", (flag, kind) => {
    const drawn = drawnWith([flag]);
    expectSameOffer(drawn);
    for (const skeleton of drawn) {
      expect(Object.keys(skeleton.icp.answers!)).toEqual(fitting(skeleton) ? ["budget", "delivery"] : [other[kind]]);
      expect(toldAbout(skeleton.icp).answer).toBe(fitting(skeleton) ? skeleton.icp.answers![kind] : undefined);
    }
  });
  it("um prazo de outro assunto não muda a entrega da proposta", () => {
    const free = drawnWith([]);
    drawnWith(["Prazo de contrato menor que 90 dias"]).forEach(({ icp, negotiation }, at) => {
      expect(Object.keys(icp.answers!)).toEqual(["budget"]);
      expect(negotiation.offer).toEqual(free[at].negotiation.offer);
    });
  });
  it("sem a data do lead, a história da entrega é a que vale para qualquer data", () => {
    const direct = SEEDS.map((at) => build(at, { ...withFlags(["Prazo de entrega maior que uma semana"]), commonObjections: ["Prazo de entrega"] }, { phase: "boss" })).filter((skeleton) => conditionKind(answerOf(skeleton)) === "delivery");
    expect(direct.length).toBeGreaterThan(0);
    for (const { negotiation } of direct) expect(negotiation).toMatchObject(PAST_DELAY_STORY);
  });
  const scenarioOf = (redFlags: string[]) => {
    const skeleton = build(0, withFlags(redFlags), { phase: "boss" });
    return { icp: skeleton.icp, negotiation: skeleton.negotiation, sale: { facts: skeleton.facts, objectionLine: "" } } as unknown as PedagogyScenario;
  };
  it("aceita o número que o lead disser só quando o caso não tem um", () => {
    const budget = "Posso gastar R$ 4.321.";
    const date = "Preciso receber em 77 dias.";
    const denied = (redFlags: string[]) => [budget, date].map((reply) => deniesPurchase(reply, scenarioOf(redFlags), []));
    expect(denied(["Orçamento abaixo de R$ 800"])).toEqual([true, true]);
    expect(denied(ownerConfig.icpCriteria!.redFlags)).toEqual([true, true]);
    expect(denied(["Sem orçamento definido", "Prazo de entrega urgente"])).toEqual([true, true]);
    expect(denied(["Orçamento abaixo de 1 milhão"])).toEqual([false, true]);
    expect(denied(["Prazo de entrega maior que uma semana"])).toEqual([true, false]);
    expect(denied(["Orçamento abaixo de 1 milhão", "Prazo de entrega maior que uma semana"])).toEqual([false, false]);
  });
  it.each<[string, boolean, boolean]>([
    ["Faturamento abaixo de R$ 50 mil", false, true], ["Faturamento abaixo de 50000", false, true], ["Empresa que fatura menos de 1 milhão", false, true], ["Quer entrega por menos de R$ 50", false, false],
    ["Já tem contrato com outra empresa por mais de 6 meses", true, false], ["Usa um concorrente há menos de duas semanas", true, false], ["Quer pagar depois de 30 dias", false, false],
    ["Menos de 10 funcionários", true, true], ["Só atende no fim de semana", true, true], ["Não tem CNPJ", true, true],
  ])("quando “%s” leva o lead a citar outros números, só confere o que continua sendo da compra", (flag, money, days) => {
    const scenario = scenarioOf([flag]);
    expect([deniesPurchase("Aqui são R$ 80 mil por mês.", scenario, []), deniesPurchase("Seria para receber em 77 dias.", scenario, [])]).toEqual([money, days]);
  });
  it("lembra o lead só do que ele já disse", () => {
    const { icp } = scenarioOf([]);
    for (const answer of Object.values(icp!.answers!)) expect(purchaseFacts(scenarioOf([]))).toContain(answer);
    const nothingTold = purchaseFacts(scenarioOf(["Orçamento abaixo de 1 milhão", "Prazo de entrega maior que uma semana"]));
    expect(nothingTold).not.toMatch(/undefined|\d|;/);
    expect(nothingTold).not.toBe("");
  });
});

// The rules of level one read the answer of the lead, exact or with "uns", and close the criterion with it.
describe("a resposta do lead comprova o critério", () => {
  it.each([["budget", 0], ["delivery", 1]] as const)("%s", (kind, index) => {
    const config = withFlags(["Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas"], ["B2B", "B2C"]);
    for (const at of SEEDS) {
      const { icp } = build(at, config);
      const factId = `red-flag:${index}`;
      for (const leadReplyText of [`Posso gastar ${icp.answers![kind]}.`, `Seria uns ${icp.answers![kind]}, no valor de hoje.`]) {
        const state = icp.failing === `redFlag:${index}` ? "confirmed" as const : "denied" as const;
        expect(validatedDisclosureFactIds({
          scenario: { icp } as PedagogyScenario & { icp: typeof icp }, intents: { asked: [`redFlag:${index}`], decision: "none", reason: "none", respectful: true },
          disclosures: [{ factId, state, quote: leadReplyText }], leadReplyText,
        }), leadReplyText).toEqual([factId]);
      }
    }
  });
});

describe("empresa com outro cadastro", () => {
  it.each<[string, string[]]>([
    ["nenhuma condição", []], ["uma condição", ["garantia de 90 dias"]], ["duas condições", ["garantia de 90 dias", "10x sem juros"]],
    ["só condições sem história escrita", ["frete grátis", "instalação grátis", "brinde na primeira compra"]],
  ])("com %s, usa as três de treino e avisa que são fictícias", (_, offerConditions) => {
    const commonObjections = ["Preço", "Prazo de entrega", "Falta de confiança", "Preciso pensar", "Falta de tempo"];
    for (const at of SEEDS) {
      const skeleton = build(at, { offerConditions, commonObjections });
      expectOneStory(skeleton);
      expect(skeleton.negotiation.fictional).toBe(true);
      expect(skeleton.negotiation.conditions.map(({ text }) => text).toSorted()).toEqual([...FICTIONAL_CONDITIONS].toSorted());
    }
  });
  it.each<[string, string[], string[]]>([
    ["desconto", ["5% de desconto no Pix", "garantia de 90 dias", "10x sem juros"], ["Preço", "Preciso pensar", "Falta de tempo"]],
    ["muitas condições", ["garantia de 1 ano", "troca em 7 dias", "suporte por WhatsApp", "12x sem juros", "10% de desconto no Pix", "5% de desconto no cartão", "entrega em 2 semanas", "frete grátis"], ["Preço", "Prazo de entrega", "Falta de confiança", "Preciso pensar", "Falta de tempo"]],
    ["entrega demorada", ["entrega em 45 dias", "garantia de 1 ano", "10x sem juros"], ["Prazo de entrega", "Preço"]],
    ["nenhuma entrega", ["garantia de 1 ano", "troca em 7 dias", "suporte por WhatsApp"], ["Prazo de entrega", "Preço"]],
  ])("com %s, os números continuam combinando com o motivo", (_, offerConditions, commonObjections) => {
    for (const at of SEEDS) {
      const skeleton = build(at, { offerConditions, commonObjections });
      expectOneStory(skeleton);
      expect(skeleton.negotiation.fictional).toBe(false);
    }
  });
  it("uma objeção que nenhuma condição da empresa pode responder usa as de treino", () => {
    const { negotiation } = build(1, { offerConditions: ["10x sem juros", "5% de desconto no Pix", "frete grátis"], commonObjections: ["Prazo de entrega"] });
    expect(negotiation.fictional).toBe(true);
  });
  it("um desconto é sempre a resposta de quem achou o valor alto", () => {
    const offerConditions = ["5% de desconto no Pix", "garantia de 90 dias", "10x sem juros"];
    const kinds = (objection: string) => new Set(SEEDS.map((at) => conditionKind(answerOf(build(at, { offerConditions, commonObjections: [objection] })))));
    expect(kinds("Preço")).toContain("discount");
    expect(kinds("Preciso pensar")).not.toContain("discount");
  });
  it.each([0, 480, 1_000, 1_500, 48_000].flatMap((ticket) => [3, 5, 7.5, 10, 20].map((percent) => [percent, ticket] as const)))("um desconto de %s por cento faz a proposta caber no orçamento, com ticket médio de %d", (percent, averageTicket) => {
    const offerConditions = [`${String(percent).replace(".", ",")}% de desconto no Pix`, "frete grátis", "instalação grátis"];
    const drawn = SEEDS.map((at) => build(at, { averageTicket, offerConditions, commonObjections: ["Preço"] })).filter(fitting);
    for (const skeleton of drawn) {
      const { facts: { budget }, negotiation: { offer: { price } } } = skeleton;
      expect(conditionKind(answerOf(skeleton))).toBe("discount");
      expect(price, `${price} ${budget}`).toBeGreaterThan(budget);
      expect(price * (1 - percent / 100), `${price} ${budget}`).toBeLessThanOrEqual(budget);
      if (percent >= 5) expect(price / budget).toBeGreaterThanOrEqual(1.05 - 1e-9);
    }
  });
  it.each<[string, string[]]>([
    ["nenhum impedimento", []], ["impedimentos sem número", ["Orçamento incompatível", "Prazo de entrega impossível"]],
    ["impedimentos de outro assunto", ["Não tem CNPJ"]], ["limite alto de orçamento", ["Orçamento abaixo de R$ 9.000"]], ["limite alto de prazo", ["Entrega em menos de 10 dias"]],
  ])("com %s, orçamento e prazo existem e combinam com a proposta", (_, redFlags) => {
    for (const at of SEEDS) expectOneStory(build(at, withFlags(redFlags, ["B2B", "B2C"])));
  });
  it.each([0, 15, 480, 48_000])("com ticket médio de %d, o orçamento combina com a proposta", (averageTicket) => {
    for (const at of SEEDS) {
      const { negotiation, facts } = build(at, { averageTicket, icpCriteria: { segments: ["B2B"], size: null, redFlags: [] }, commonObjections: ["Preço"] }, { phase: "boss" });
      expect(negotiation.offer.price / facts.budget).toBeGreaterThanOrEqual(1.05);
      expect(negotiation.offer.price / facts.budget).toBeLessThanOrEqual(1.15);
    }
  });
  it("quem precisa ouvir outra pessoa não decide sem ninguém", () => {
    const decidersOf = (objection: string, segments: IcpCriteria["segments"]) =>
      new Set(SEEDS.map((at) => build(at, { commonObjections: [objection], icpCriteria: { segments, size: null, redFlags: [] } }, { phase: "boss" }).facts.decider));
    for (const segments of [["B2B"], ["B2C"]] as IcpCriteria["segments"][]) {
      const alone = [...decidersOf("Preço", segments)].filter((decider) => !decidersOf("Não decide sozinho", segments).has(decider));
      expect(alone).toHaveLength(1);
    }
    expect(decidersOf("Precisa falar com o sócio", ["B2B"]).size).toBe(1);
  });
  it("sem critérios do ICP não há caso", () => expect(() => build(0, { icpCriteria: null })).toThrow());
  it("serve para a empresa de demonstração", () => {
    for (const at of SEEDS) expectOneStory(build(at, demoTenantConfig));
  });
});

describe("banco de fatos do problema", () => {
  const lists = [PROBLEM_FACTS.today, ...Object.values(PROBLEM_FACTS.obstacle), ...Object.values(PROBLEM_FACTS.impact)];
  const all = lists.flat();
  it("tem pelo menos três variantes por lista", () => {
    for (const list of lists) expect(new Set(list.map(({ fact }) => fact)).size).toBeGreaterThanOrEqual(3);
  });
  it("cada fato é reconhecido quando o lead o conta, e a pergunta não o entrega", () => {
    for (const { fact, topic, question } of all) {
      expect(tellsFact(new Set(stemsOf(fact)), fact), fact).toBe(true);
      expect(tellsFact(new Set(stemsOf(`${topic} ${question}`)), fact), fact).toBe(false);
    }
  });
  it("o problema é só o que dá errado: nenhum conta a perda, que é o impacto", () => {
    for (const { fact } of Object.values(PROBLEM_FACTS.obstacle).flat()) expect(plainProblem(fact), fact).toBe(fact);
    for (const [kind, impacts] of Object.entries(PROBLEM_FACTS.impact)) for (const problem of PROBLEM_FACTS.obstacle[kind as keyof typeof PROBLEM_FACTS.obstacle]) for (const { fact } of impacts) {
      expect(tellsFact(new Set(stemsOf(problem.fact)), fact), `${problem.fact} | ${fact}`).toBe(false);
    }
  });
  it("cada pergunta chega à etapa do seu fato", () => {
    const stages = [["today", PROBLEM_FACTS.today], ["obstacle", Object.values(PROBLEM_FACTS.obstacle).flat()], ["impact", Object.values(PROBLEM_FACTS.impact).flat()]] as const;
    for (const [stage, facts] of stages) for (const { question } of facts) expect([question, [...askedStages(question, { impact: true })]]).toEqual([question, [stage]]);
  });
  it("nenhum fato conta o motivo nem o sinal que vêm depois", () => {
    for (const [kind, stories] of Object.entries(NEGOTIATION_STORIES)) {
      const by = kind as keyof typeof NEGOTIATION_STORIES;
      const facts = [...PROBLEM_FACTS.today, ...PROBLEM_FACTS.obstacle[by], ...PROBLEM_FACTS.impact[by]];
      for (const { fact } of facts) for (const { sign, reason } of stories) for (const later of [sign, reason]) expect(tellsFact(new Set(stemsOf(fact)), later), `${fact} | ${later}`).toBe(false);
    }
  });
});

describe("a voz entra no caso pronto", () => {
  const voice: SaleVoice = { opening: "Oi, vocês podem me ajudar?", objection: "Achei o valor alto.", product: "computador para jogos", routine: "Jogo com amigos à noite.", closing: { won: "Pode seguir.", lost: "Fica para depois." } };
  it("sem mudar nenhum fato, número ou condição", () => {
    const skeleton = build(3);
    const { icp, leadCase, negotiation, sale } = withVoice(skeleton, voice);
    expect(icp).toEqual(skeleton.icp);
    expect(leadCase).toEqual({ ...skeleton.leadCase, routine: voice.routine });
    expect(negotiation).toEqual({ ...skeleton.negotiation, offer: { ...skeleton.negotiation.offer, product: voice.product }, routine: voice.routine, closing: voice.closing });
    expect(sale).toEqual({ facts: skeleton.facts, objectionLine: voice.objection });
  });
  it("o problema escrito pela IA toma o lugar dos fatos prontos, e o dia a dia é como é hoje", () => {
    const skeleton = build(3);
    const [problem, impact] = ["Trava no meio da partida.", "Ontem perdi a final por causa disso."];
    const { leadCase } = withVoice(skeleton, { ...voice, problem, impact });
    expect(leadCase!.clues.map(({ fact }) => fact)).toEqual([voice.routine, problem, impact]);
    expect(leadCase!.reason.split("\n")).toEqual([voice.routine, problem, impact]);
    expect(leadCase!.clues.map(({ id, question }) => [id, question])).toEqual(skeleton.leadCase.clues.map(({ id, stage }) => [id, STAGE_QUESTIONS[stage][0]]));
  });
  it("dá uma negociação que as regras do Nível 3 aceitam e um problema com as três etapas", () => {
    for (const at of SEEDS) {
      const { leadCase, negotiation } = withVoice(build(at), voice);
      expect(negotiationIsPlayable(negotiation!, voice.objection, []), `${negotiation!.sign} ${negotiation!.reason}`).toBe(true);
      expect(completedStages(leadCase!.clues, new Set(leadCase!.clues.map(({ id }) => id)))).toHaveLength(3);
      expect(leadCase!.need).toBe(build(at).pain);
    }
  });
});
