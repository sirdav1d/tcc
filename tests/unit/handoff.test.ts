import { describe, expect, it } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { RESERVE_SALE_OPENINGS } from "@/constants/reserve-cases";
import { DECIDES_ALONE, SHARED_DECIDERS } from "@/constants/opportunity-stories";
import { MEETING_REPLIES } from "@/constants/handoff";
import { reserveSaleVoice } from "@/helpers/ai/opportunity-prompts";
import { bookSlot, findSlot, HANDOFF_FIELDS, handoffAccepts, meetingSlots, recordReport, reportsLeft } from "@/helpers/game/handoff";
import { reviewCrm, reviewReport } from "@/helpers/game/handoff-review";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { conditionKind, objectionTopic } from "@/helpers/game/negotiation-case";
import { buildSaleSkeleton, withVoice } from "@/helpers/game/opportunity-case";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import type { CrmState, TenantConfig, UserJourney } from "@/types/domain";
import type { CrmFieldId, CrmFieldReview, DiagnosisReview, NegotiationCase, PedagogyScenario, SaleFacts } from "@/types/pedagogy";

const ownerConfig: TenantConfig = {
  ...demoTenantConfig, market: "Computadores", averageTicket: 1500, commonObjections: ["Preço", "Prazo de entrega"],
  offerConditions: ["garantia de 90 dias", "parcelamento em até 10x sem juros", "entrega em até 48 horas"],
  productPainPoints: ["Não consegue rodar jogos em alta resolução", "Não consegue trabalhar em alta performance"],
  icpCriteria: { segments: ["B2B", "B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] },
};
const contact = { name: "Renata Vieira", role: "Cliente" };
const saleAt = (at: number, config: Partial<TenantConfig> = {}): PedagogyScenario => {
  const tenantConfig = { ...ownerConfig, ...config };
  const seed = `passagem-${at}`;
  const journey = { id: `jornada-${at}`, consecutiveSimulationWins: at % 7, recoveryWinsNeeded: 0 } as UserJourney;
  const skeleton = buildSaleSkeleton({ seed, levelId: 5, phase: "simulation", journey, tenantConfig });
  return {
    ...createPedagogyScenario({ seed, levelId: 5, phase: "simulation", tenantConfig, contact }),
    ...withVoice(skeleton, reserveSaleVoice(skeleton, "S", tenantConfig.market)),
  };
};
const base = saleAt(0);

// One case with every value known, so each test changes only what it is about.
const conditions = [
  { id: "c1", text: "garantia de 90 dias" }, { id: "c2", text: "parcelamento em até 10x sem juros" }, { id: "c3", text: "entrega em até 48 horas" },
];
const caseWith = (facts: Partial<SaleFacts> = {}, negotiation: Partial<NegotiationCase> = {}): PedagogyScenario => ({
  ...base,
  leadCase: {
    ...base.leadCase!, need: "Não consegue rodar jogos em alta resolução", complaint: "Não consegue rodar jogos em alta resolução.",
    clues: [
      { id: "today-1", stage: "today", fact: "Isso acontece quase toda semana, e eu sempre perco um tempão.", topic: "", question: "", decisive: true },
      { id: "obstacle-1", stage: "obstacle", fact: "Já comprei um novo no ano passado e me arrependi.", topic: "", question: "", decisive: true },
    ],
  },
  negotiation: {
    ...base.negotiation!, conditions, answerId: "c1", objection: "Preço", literal: false,
    offer: { product: "computador gamer", price: 1700, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" },
    sign: "Já passei raiva com isso antes.", reason: "O último que comprei deu problema em poucas semanas, e ninguém quis resolver.", ...negotiation,
  },
  sale: { facts: { budget: 1500, decider: DECIDES_ALONE, deadlineDays: 14, ...facts }, objectionLine: "Gostei da proposta, só que R$ 1.700 fica pesado para mim." },
});
const said = {
  opening: "Oi, tudo bem? Não consigo rodar jogos em alta resolução. Vocês podem me ajudar?",
  budget: "Consigo gastar até R$ 1.500.", authority: "Só eu decido, é uma compra minha.", timing: "Preciso disso em 14 dias.",
  today: "Isso acontece quase toda semana, e eu sempre perco um tempão.", obstacle: "Já comprei um novo no ano passado e me arrependi.",
  objection: "Gostei da proposta, só que R$ 1.700 fica pesado para mim.", reason: "O último que comprei deu problema em poucas semanas, e ninguém quis resolver.",
};
const everything = Object.values(said);
const crm = (fields: Partial<CrmState>): CrmState => ({ company: "", contactName: "", authority: "", pain: "", budget: "", timing: "", nextStep: "", scheduledAt: "", notes: "", ...fields });
const verdictOf = (field: CrmFieldId, value: string, scenario = caseWith(), leadTexts = everything) =>
  reviewCrm({ crm: crm({ [field]: value }), scenario, leadTexts }).find((item) => item.field === field)!.verdict;

describe("orçamento do CRM", () => {
  it.each(["1500", "R$ 1.500,00", "1,5 mil", "1.5 mil", "1.5k", "uns 1500 reais", "mil e quinhentos", "Até 1500,00", "R$1500", "1 mil e 500", "1.500 (a proposta foi de 1.700)", "1500 em até 10x", "R$ 1.500/máquina"])("“%s” é o valor que o lead disse", (value) =>
    expect(verdictOf("budget", value)).toBe("right"));
  it.each(["1700", "R$ 1.050", "15 mil", "150", "dois mil", "entre R$ 1.500 e R$ 2.000", "não sei", "14 dias", ""])("“%s” não é", (value) => expect(verdictOf("budget", value)).toBe("wrong"));
  it("o valor certo que o lead não disse fica como não contado", () => {
    expect(verdictOf("budget", "1500", caseWith(), [said.opening, said.objection])).toBe("not-said");
  });
  it("lê o valor do lead escrito de outro jeito", () => {
    for (const line of ["tenho 1500", "uns mil e quinhentos", "1,5 mil no máximo"]) expect(verdictOf("budget", "1500", caseWith(), [line])).toBe("right");
  });
  it("sem número no caso, vale o que o lead disse", () => {
    const scenario = { ...caseWith(), sale: undefined };
    expect(verdictOf("budget", "1500", scenario, [said.budget])).toBe("right");
    expect(verdictOf("budget", "900", scenario, [said.budget])).toBe("wrong");
    expect(verdictOf("budget", "ainda vai definir", scenario, [said.opening])).toBe("not-said");
  });
});

describe("prazo do CRM", () => {
  it.each(["14 dias", "duas semanas", "2 semanas", "em até 14 dias", "quatorze dias", "14", "daqui a duas semanas", "14 dias, a entrega leva 7 dias úteis"])("“%s” é o prazo que o lead disse", (value) =>
    expect(verdictOf("timing", value)).toBe("right"));
  it.each(["10 dias", "1 mês", "7 dias", "três semanas", "15 dias", "sem pressa", "1500"])("“%s” não é", (value) => expect(verdictOf("timing", value)).toBe("wrong"));
  it.each<[number, string, string]>([[15, "duas semanas", "right"], [30, "um mês", "right"], [30, "4 semanas", "right"], [20, "3 semanas", "right"], [20, "2 semanas", "wrong"], [1.5, "36h", "right"], [7, "uma semana", "right"], [15, "uma quinzena", "right"]])(
    "%d dias e “%s”: %s", (deadlineDays, value, verdict) => {
      const told = deadlineDays < 2 ? `${deadlineDays * 24} horas` : `${deadlineDays} dias`;
      expect(verdictOf("timing", value, caseWith({ deadlineDays }), [`Preciso em ${told}.`])).toBe(verdict);
    });
  it("o prazo certo que o lead não disse fica como não contado", () => expect(verdictOf("timing", "14 dias", caseWith(), [said.opening])).toBe("not-said"));
  it("uma data não pode ser conferida com o número de dias, então não conta como errada", () => {
    expect(verdictOf("timing", "até 11/01")).toBe("not-said");
    expect(verdictOf("timing", "11/01", caseWith(), ["Preciso disso até 11/01."])).toBe("right");
    expect(verdictOf("timing", "10 dias, até 11/01")).toBe("wrong");
  });
});

describe("contato do CRM", () => {
  it.each(["Renata", "renata", "RENATA VIEIRA", "Renata Vieira", "Dona Renata", "Renata (WhatsApp)"])("aceita “%s”", (value) => expect(verdictOf("contactName", value)).toBe("right"));
  it.each(["Bruna", "Bruna Vieira", "Renata Barbosa", "x", ""])("recusa “%s”", (value) => expect(verdictOf("contactName", value)).toBe("wrong"));
  it("um sobrenome que ninguém pode conferir não conta como errado", () => {
    expect([verdictOf("contactName", "Renata Souza"), verdictOf("contactName", "Renata Computadores")]).toEqual(["not-said", "not-said"]);
  });
  it.each([["Aline Duarte", "Luana"], ["Helena Duarte", "Aline"], ["Bruno Duarte", "Bianca"]])("para %s, “%s” é outra pessoa", (name, value) => {
    expect(verdictOf("contactName", value, { ...caseWith(), identity: { ...base.identity, contact: { name, role: "Cliente" } } })).toBe("wrong");
  });
  it("não depende de acento", () => {
    const scenario = { ...caseWith(), identity: { ...base.identity, contact: { name: "Débora Ribeiro", role: "Cliente" } } };
    expect(verdictOf("contactName", "debora", scenario)).toBe("right");
  });
});

describe("quem decide no CRM", () => {
  const [board, partner, boss] = SHARED_DECIDERS.B2B;
  const [family, sibling] = SHARED_DECIDERS.B2C;
  const told: Record<string, string> = {
    [DECIDES_ALONE]: "Quem decide sou eu.", [board]: "Isso passa pela diretoria.", [partner]: "Eu e meu sócio decidimos.", [boss]: "Minha chefe é quem aprova.",
    [family]: "A família decide em conjunto.", [sibling]: "Decido junto com meu irmão.",
  };
  const verdict = (decider: string, value: string, texts = [told[decider]]) => verdictOf("authority", value, caseWith({ decider }), texts);
  it.each([
    "ele mesmo", "ela mesma", "o próprio cliente", "decide sozinho", "Decide sozinha", "só ela", "Renata", "a própria Renata", "o cliente", "quem está comprando", "não depende de ninguém",
    "ela mesma, que é diretora", "é a decisora", "tem autonomia para decidir", "Ele é sócio e decide sozinho", "ela, sem precisar da diretoria", "a decisão é dela",
  ])("quando o lead decide sem mais ninguém, aceita “%s”", (value) => expect(verdict(DECIDES_ALONE, value)).toBe("right"));
  it.each(["a diretoria", "ele e o sócio", "ela com o marido", "não decide sozinha, depende da diretoria", "a família", "ela consulta o chefe", "não sei"])("e recusa “%s”", (value) => expect(verdict(DECIDES_ALONE, value)).toBe("wrong"));
  it.each<[string, string]>([
    [board, "a diretoria"], [board, "Diretoria da empresa"], [board, "o diretor"], [board, "não é ela, é a diretoria"], [board, "não é ela é a diretoria"], [board, "não decide sozinha, precisa da diretoria"],
    [partner, "sócio"], [partner, "ele e o socio"], [partner, "ela mesma, junto com a sócia"], [boss, "a chefia da área"], [boss, "o chefe dela"], [boss, "gerente da área"],
    [family, "a família"], [family, "a familia toda junta"], [family, "ela e o marido"], [sibling, "ele e o irmão"], [sibling, "junto com a irmã"], [sibling, "a família, com o irmão"],
  ])("para “%s”, aceita “%s”", (decider, value) => expect(verdict(decider, value)).toBe("right"));
  it.each<[string, string]>([
    [board, "ela mesma"], [board, "o sócio"], [board, "decide sozinha, sem a diretoria"], [board, "não é a diretoria, é ela"], [partner, "a diretoria"], [boss, "ele mesmo"], [family, "só ela"], [family, "ele e o irmão"], [sibling, "a esposa"], [board, "a diretoria ou a família"],
  ])("para “%s”, recusa “%s”", (decider, value) => expect(verdict(decider, value)).toBe("wrong"));
  it("quem o lead não citou fica como não contado", () => {
    for (const decider of [DECIDES_ALONE, board, partner, boss, family, sibling]) expect(verdict(decider, decider, [said.opening, "Por esse valor, não decido na hora."])).toBe("not-said");
  });
  it.each(["Só eu decido.", "Eu mesma resolvo e decido.", "Quem decide é só quem está comprando, ou seja, eu.", "Decido sem consultar ninguém.", "Decido sozinha.", "Eu.", "É comigo mesmo."])("entende “%s” como quem decide sem mais ninguém", (line) =>
    expect(verdict(DECIDES_ALONE, "ela mesma", [line])).toBe("right"));
});

describe("problema do CRM", () => {
  it.each(["Não consegue rodar jogos em alta resolução", "jogos travando", "travamento nos jogos", "não consegue jogar", "o computador não roda jogos", "perde tempo toda semana com isso", "comprou um novo e se arrependeu"])("aceita “%s”", (value) =>
    expect(verdictOf("pain", value)).toBe("right"));
  it.each(["Não consegue trabalhar em alta performance", "x", "não sei", ""])("recusa “%s”", (value) => expect(verdictOf("pain", value)).toBe("wrong"));
  it.each(["computador lento", "travando", "quer um notebook mais barato"])("outras palavras podem ser do mesmo problema, então “%s” não conta como errado", (value) => expect(verdictOf("pain", value)).toBe("not-said"));
  it("aceita as palavras que o lead usou para falar do mesmo problema", () => {
    expect(verdictOf("pain", "PC trava e desliga", caseWith(), ["Meu PC trava e desliga quando abro um jogo pesado."])).toBe("right");
  });
  it("um fato do caso que o lead não contou fica como não contado", () => {
    expect(verdictOf("pain", "comprou um novo e se arrependeu", caseWith(), [said.opening])).toBe("not-said");
    // The lead opens the conversation with the registered problem, in words of its own.
    expect(verdictOf("pain", caseWith().leadCase!.need, caseWith(), ["Olá. A máquina não acompanha o que eu faço."])).toBe("right");
  });
});

describe("objeção e condição no CRM", () => {
  it.each([
    "preço, fechou com garantia de 90 dias", "Achou caro. Combinamos garantia de 3 meses", "valor alto; garantia de noventa dias", "R$ 1.700 ficou pesado, garantia de 90 dias", "Preço / garantia 90 dias",
    "medo de o novo dar problema em poucas semanas, garantia de 90 dias", "preço (ofereci 10x antes), garantia de 90 dias",
  ])("aceita “%s”", (value) => expect(verdictOf("notes", value)).toBe("right"));
  it.each([
    "preço, fechou com garantia de 1 ano", "preço, fechou com garantia", "preço", "garantia de 90 dias", "preço, fechou em 10x sem juros", "preço, garantia de 60 dias e suporte por 2 anos", "",
  ])("recusa “%s”", (value) => expect(verdictOf("notes", value)).toBe("wrong"));
  it.each<[string, string, string]>([
    ["c2", "Preço", "preço, parcelou em 10 vezes"], ["c2", "Preço", "achou caro, dividimos em dez parcelas sem juros"], ["c2", "Preço", "caro, 10x de 170"],
    ["c3", "Prazo de entrega", "demora da entrega, entrega em 48h"], ["c3", "Prazo de entrega", "prazo, chega em 2 dias"],
    ["c1", "Precisa falar com o sócio", "quer consultar outra pessoa, garantia de 90 dias"], ["c1", "Já tenho fornecedor", "tem outro fornecedor, garantia de 90 dias"], ["c1", "Não conheço a empresa", "desconfiança, garantia de 90 dias"],
  ])("lê a condição %s com a objeção “%s”: %s", (answerId, objection, value) => expect(verdictOf("notes", value, caseWith({}, { answerId, objection }))).toBe("right"));
  it("uma objeção escrita pela empresa, dita com outras palavras, não conta como errada", () => {
    const scenario = caseWith({}, { objection: "Meu time não vai aderir a mais uma ferramenta" });
    expect(verdictOf("notes", "o time não vai usar, garantia de 90 dias", scenario)).toBe("right");
    expect(verdictOf("notes", "resistência da equipe, garantia de 90 dias", scenario)).toBe("not-said");
    expect(verdictOf("notes", "fechou com garantia de 90 dias", scenario)).toBe("wrong");
    expect(verdictOf("notes", "resistência da equipe, garantia de 1 ano", scenario)).toBe("wrong");
  });
  it("uma condição sem número só precisa ser citada", () => {
    const scenario = caseWith({}, { conditions: [{ id: "c1", text: "Frete grátis para todo o Brasil" }, ...conditions.slice(1)] });
    expect(verdictOf("notes", "preço, combinamos frete gratuito", scenario)).toBe("right");
    expect(verdictOf("notes", "preço, combinamos outra coisa", scenario)).toBe("wrong");
  });
});

it("um CRM sem nada preenchido não tem nenhum campo certo", () => {
  expect(reviewCrm({ crm: {}, scenario: caseWith(), leadTexts: everything })).toEqual(HANDOFF_FIELDS.map((field) => ({ field, verdict: "wrong" })));
});

describe("CRM conferido em casos sorteados", () => {
  const companies: Partial<TenantConfig>[] = [
    {}, { commonObjections: ["Preciso falar com o sócio", "Não conheço a empresa", "Já tenho fornecedor"] },
    { averageTicket: 48_000, productPainPoints: demoTenantConfig.productPainPoints, commonObjections: demoTenantConfig.commonObjections, offerConditions: [] },
    { offerConditions: ["Garantia de 1 ano, com conserto ou troca sem custo", "5% de desconto no Pix", "Devolução do valor em até 15 dias se você mudar de ideia", "Suporte por 6 meses"] },
  ];
  const OBJECTION_IN_CRM = { price: "Achou caro", delivery: "A entrega demora", trust: "Tem medo de não funcionar", opinion: "Quer pensar", general: "" };
  const cases = companies.flatMap((config) => Array.from({ length: 60 }, (_, at) => saleAt(at, config)));
  const answerOf = ({ negotiation }: PedagogyScenario) => negotiation!.conditions.find(({ id }) => id === negotiation!.answerId)!.text;
  const filled = (scenario: PedagogyScenario) => {
    const { facts } = scenario.sale!;
    const { objection } = scenario.negotiation!;
    return crm({
      contactName: "renata", budget: String(facts.budget), authority: facts.decider, pain: scenario.leadCase!.need, timing: `${facts.deadlineDays} dias`,
      notes: `${OBJECTION_IN_CRM[objectionTopic(objection)] || objection}, combinamos ${answerOf(scenario)}`,
    });
  };
  const conversation = (scenario: PedagogyScenario) => {
    const { facts, objectionLine } = scenario.sale!;
    return [
      RESERVE_SALE_OPENINGS[0].S.replace("{}", scenario.leadCase!.need), `Tenho R$ ${facts.budget.toLocaleString("pt-BR")}.`, facts.decider === DECIDES_ALONE ? "Só eu decido." : `Quem decide é ${facts.decider}.`,
      `Preciso em ${facts.deadlineDays} dias.`, ...scenario.leadCase!.clues.map(({ fact }) => fact), objectionLine, scenario.negotiation!.reason,
    ];
  };
  it("um CRM preenchido com o que o lead contou está todo certo", () => {
    for (const scenario of cases) {
      const review = reviewCrm({ crm: filled(scenario), scenario, leadTexts: conversation(scenario) });
      expect(review.map(({ field }) => field)).toEqual(["contactName", "budget", "authority", "timing", "pain", "notes"]);
      expect(review.filter(({ verdict }) => verdict !== "right"), JSON.stringify([filled(scenario), scenario.negotiation, scenario.sale])).toEqual([]);
    }
  });
  it("outro valor, outro prazo e outra condição são errados em todos", () => {
    for (const scenario of cases) {
      const { facts } = scenario.sale!;
      const wrong = { ...filled(scenario), budget: String(facts.budget + 137), timing: `${facts.deadlineDays + 40} dias`, notes: "Preço, combinamos 37% de desconto" };
      const review = new Map(reviewCrm({ crm: wrong, scenario, leadTexts: conversation(scenario) }).map(({ field, verdict }) => [field, verdict]));
      expect([review.get("budget"), review.get("timing"), review.get("notes")], JSON.stringify(facts)).toEqual(["wrong", "wrong", "wrong"]);
    }
  });
  it("sorteia condições de tipos diferentes", () => expect(new Set(cases.map((scenario) => conditionKind(answerOf(scenario)))).size).toBeGreaterThanOrEqual(5));
});

describe("relatório para o closer", () => {
  const good = "Renata não consegue rodar jogos, e isso acontece quase toda semana. Já comprou um novo e se arrependeu. Achou caro, e fechamos com garantia de 90 dias.";
  const right: CrmFieldReview[] = HANDOFF_FIELDS.map((field) => ({ field, verdict: "right" }));
  const crmWith = (...changes: CrmFieldReview[]) => right.map((item) => changes.find(({ field }) => field === item.field) ?? item);
  const support = { diagnosisQuote: "acontece toda semana", leadQuote: said.today };
  const judged = (over: Partial<DiagnosisReview> = {}): DiagnosisReview => ({ approved: true, problem: null, supports: [support, support], invented: null, missedStage: null, ...over });
  const review = (report: string, over: Partial<Parameters<typeof reviewReport>[0]> = {}) =>
    reviewReport({ report, crm: right, scenario: caseWith(), diagnosis: judged(), leadTexts: everything, ...over });
  const refused = (result: ReturnType<typeof review>) => { expect(result.approved).toBe(false); return result.notice!; };

  it("com tudo certo, aprova sem aviso", () => expect(review(good)).toEqual({ approved: true, notice: null }));
  it.each([
    "Achou os R$ 1.700 caros, só tem 1.500 e precisa em 2 semanas. Convenceu com a garantia de três meses.",
    "Passou 200 reais do que Renata tinha. Ofereci 10x de 170, mas o que resolveu foi a garantia de 90 dias.",
    "Comprou 1 e se arrependeu, perdeu um dia com isso e tentou 2 vezes. Garantia de 90 dias.",
  ])("aceita números que saem da conversa: %s", (report) => expect(review(report).approved).toBe(true));
  it("sem a condição combinada, recusa e fala da condição, sem dizer qual é", () => {
    const notice = refused(review("Renata não consegue rodar jogos e já comprou um novo. Achou caro."));
    expect(notice).toContain("condição");
    expect(notice).not.toMatch(/garantia|90/);
  });
  it.each([["um ano", "garantia de um ano"], ["1 ano", "garantia de 1 ano"], ["120 dias", "garantia de 120 dias"]])("com o número errado na condição (%s), recusa sem dizer o certo", (_, condition) => {
    const notice = refused(review(good.replace("garantia de 90 dias", condition)));
    expect(notice).not.toContain("90");
    if (/\d/.test(condition)) expect(notice).toContain(`“${condition.replace("garantia de ", "")}”`);
  });
  it("cita uma vez só o número errado da condição", () => expect(refused(review(good.replace("90 dias", "2 anos"))).split("2 anos")).toHaveLength(2));
  it("sem o número da condição, recusa", () => expect(refused(review("Renata não roda jogos. Fechamos com garantia."))).toContain("número"));
  it.each(["R$ 2.300", "2.300 reais", "5 mil"])("dinheiro que não é do caso é citado no aviso: %s", (money) => {
    expect(refused(review(`${good} Tem ${money}.`))).toContain(`“${money}”`);
  });
  it.each([
    "Quer jogar em 4K.", "Lead quente, 90% de chance de fechar.", "Comprou um há 1 ano.", "Comprou outro em 2025.", "Fechar ainda em 2026.", "Sugiro ligar às 10h.", "Em 3 dias retorno.", "Falamos por 1 hora.", "Monitor 144 Hz.",
    "Proposta nº 1042.", "CNPJ 12.345.678/0001-90", "tel 11 99999-1234", "Tem 10 mil seguidores.", "Parcelas de uns R$ 570 em 3x.", "Passou R$ 200 do orçamento.", "Quer 2, dá R$ 3.400.", "Uns R$ 1.650, quase isso.",
  ])("um número sobre outra coisa, ou que sai das contas do caso, não recusa: %s", (sentence) => {
    expect(review(`${good} ${sentence}`)).toEqual({ approved: true, notice: null });
    expect(verdictOf("notes", `preço, garantia de 90 dias. ${sentence}`)).toBe("right");
  });
  it("um fato inventado é citado no aviso", () => {
    const notice = refused(review(`${good} Tem pressa.`, { diagnosis: judged({ approved: false, problem: "invented", invented: "Tem pressa." }) }));
    expect(notice).toContain("Renata não disse isto: “Tem pressa”");
  });
  it("a condição e a proposta não contam como invenção, mesmo que a IA aponte", () => {
    for (const invented of ["fechamos com garantia de 90 dias", "Achou caro", "Renata aceitou a proposta de R$ 1.700"]) {
      expect(review(good, { diagnosis: judged({ approved: false, problem: "invented", invented }) })).toEqual({ approved: true, notice: null });
    }
  });
  it.each(HANDOFF_FIELDS)("um campo errado no CRM recusa, e o aviso diz qual: %s", (field) => {
    const only = refused(review(good, { crm: crmWith({ field, verdict: "wrong" }) }));
    expect(only).toContain("CRM");
    const others = HANDOFF_FIELDS.filter((other) => other !== field).map((other) => refused(review(good, { crm: crmWith({ field: other, verdict: "wrong" }) })));
    expect(others).not.toContain(only);
  });
  it("vários campos errados saem juntos em um aviso só", () => {
    const notice = refused(review(good, { crm: crmWith({ field: "budget", verdict: "wrong" }, { field: "timing", verdict: "wrong" }) }));
    expect(notice).toMatch(/Orçamento.*Prazo/);
    expect(notice).not.toContain("Contato");
  });
  it("um campo que o lead não contou não recusa", () => {
    expect(review(good, { crm: HANDOFF_FIELDS.map((field) => ({ field, verdict: "not-said" as const })) })).toEqual({ approved: true, notice: null });
  });
  it("sem a necessidade ou com menos de duas coisas que o lead contou, recusa", () => {
    const need = refused(review(good.replace("não consegue rodar jogos, e isso", "tem um problema que"), { diagnosis: judged({ approved: false, problem: "conclusion" }) }));
    const vague = "Renata quer melhorar. Fechamos com garantia de 90 dias.";
    const facts = refused(review(vague, { diagnosis: judged({ approved: false, problem: "support", supports: [support] }) }));
    expect(need).not.toBe(facts);
  });
  it("o problema também conta quando está com as palavras que o lead usou ao chegar", () => {
    const report = "O PC dela trava e desliga sem parar. Já comprou um novo e se arrependeu. Garantia de 90 dias.";
    const missing = judged({ approved: false, problem: "conclusion" });
    expect(review(report, { diagnosis: missing, leadTexts: ["Oi! Meu PC trava e desliga toda hora. Vocês me ajudam?", ...everything.slice(1)] }).approved).toBe(true);
    expect(review(report, { diagnosis: missing }).approved).toBe(false);
  });
  it("a IA sozinha não diz que falta o problema quando ele está escrito", () => {
    expect(review(good, { diagnosis: judged({ approved: false, problem: "conclusion" }) })).toEqual({ approved: true, notice: null });
  });
  it("o aviso junta tudo o que falta corrigir, e a condição vem primeiro", () => {
    const notice = refused(review("Renata tem pressa.", { crm: crmWith({ field: "budget", verdict: "wrong" }), diagnosis: judged({ approved: false, problem: "conclusion", invented: "tem pressa", supports: [] }) }));
    const order = ["condição", "tem pressa", "orçamento do CRM", "precisa."].map((part) => notice.indexOf(part));
    expect(order).not.toContain(-1);
    expect(order).toEqual(order.toSorted((left, right) => left - right));
  });
  it.each([
    "envio em até 3 dias úteis", "início em até 5 dias", "frete expresso em 2 dias", "começamos em 3 dias", "instalação inicia em 7 dias", "retirada na loja em 2 horas", "plano trimestral em 3x", "atendimento 24 horas",
    "devolução do valor em até 15 dias", "desconto de 10% no Pix", "suporte dedicado por 6 meses", "primeiro mês com acompanhamento de um professor",
  ])("a condição copiada como a empresa escreveu é sempre reconhecida: %s", (text) => {
    const scenario = caseWith({}, { conditions: [{ id: "c1", text }, ...conditions.slice(1)] });
    expect(review(good.replace("garantia de 90 dias", text), { scenario })).toEqual({ approved: true, notice: null });
    expect(verdictOf("notes", `preço. combinamos ${text}`, scenario)).toBe("right");
  });
  it("“meio ano” é o mesmo que seis meses, e a condição sem o número continua recusada", () => {
    const scenario = caseWith({}, { conditions: [{ id: "c1", text: "suporte dedicado por 6 meses" }, ...conditions.slice(1)] });
    expect(review(good.replace("garantia de 90 dias", "suporte por meio ano"), { scenario }).approved).toBe(true);
    expect(refused(review(good.replace("garantia de 90 dias", "suporte dedicado"), { scenario }))).toContain("número certo");
  });
  describe("quando nenhuma IA responde", () => {
    it.each([
      "Não roda jogos. Perde um tempão com isso toda semana. Pagou por outro no ano passado e se arrependeu. Garantia de 90 dias.", "Não roda jogos. Ninguém quis resolver o último. Quer parar de improvisar. Garantia de 90 dias.",
      "Não roda jogos. Traumatizado com fornecedor antigo. Cansou de remendo caseiro. Garantia de 90 dias.",
    ])("aceita fatos contados na terceira pessoa ou com outras palavras: %s", (report) => expect(review(report, { diagnosis: null })).toEqual({ approved: true, notice: null }));
    it("valem as conferências do servidor e duas provas no que o lead disse", () => {
      expect(review(good, { diagnosis: null })).toEqual({ approved: true, notice: null });
      expect(review("Renata quer melhorar. Fechamos com garantia de 90 dias.", { diagnosis: null }).approved).toBe(false);
      expect(review("Renata não consegue rodar jogos em alta resolução. Fechamos com garantia de 90 dias.", { diagnosis: null }).approved).toBe(false);
    });
    it("o valor e o prazo que o lead disse são duas coisas que ele contou", () => {
      expect(review("Tem 1500 para gastar e precisa em 14 dias. Garantia de 90 dias.", { diagnosis: null })).toEqual({ approved: true, notice: null });
    });
    it("a condição errada e o CRM errado continuam recusando", () => {
      expect(review(good.replace("90 dias", "2 anos"), { diagnosis: null }).approved).toBe(false);
      expect(review(good, { diagnosis: null, crm: crmWith({ field: "notes", verdict: "wrong" }) }).approved).toBe(false);
    });
  });
  it("nenhum aviso tem travessão nem o valor certo", () => {
    const wrong = crmWith(...HANDOFF_FIELDS.map((field) => ({ field, verdict: "wrong" as const })));
    expect(refused(review("x", { crm: wrong, diagnosis: null }))).not.toMatch(/—|1\.?500|90|14|garantia/);
  });
  it("a condição certa é aceita em todos os casos sorteados", () => {
    for (let at = 0; at < 60; at += 1) {
      const scenario = saleAt(at);
      const { conditions: panel, answerId } = scenario.negotiation!;
      const text = (id: string) => panel.find((condition) => condition.id === id)!.text;
      const facts = scenario.leadCase!.clues.map(({ fact }) => fact);
      const report = `${facts.join(" ")} Combinamos ${text(answerId)}.`;
      expect(reviewReport({ report, crm: right, scenario, diagnosis: null, leadTexts: ["Oi", ...facts] }), report).toEqual({ approved: true, notice: null });
      const other = panel.find(({ id }) => id !== answerId)!.id;
      expect(reviewReport({ report: `${facts.join(" ")} Combinamos ${text(other)}.`, crm: right, scenario, diagnosis: null, leadTexts: ["Oi", ...facts] }).approved).toBe(false);
    }
  });
});

describe("envios do relatório", () => {
  const review = (approved: boolean) => ({ approved, notice: approved ? null : "O relatório não diz do que Renata precisa." });
  const crmReview: CrmFieldReview[] = [{ field: "budget", verdict: "not-said" }];
  const send = (handoff: Parameters<typeof recordReport>[0], approved: boolean, phase: "simulation" | "boss", text = "relatório") => recordReport(handoff, { text, crm: crmReview, review: review(approved), phase });
  it("são dois na simulação e um no desafio", () => {
    expect([reportsLeft("simulation", undefined), reportsLeft("boss", undefined)]).toEqual([2, 1]);
    const first = send(undefined, false, "simulation").handoff;
    expect(reportsLeft("simulation", first)).toBe(1);
    expect(reportsLeft("boss", first)).toBe(0);
    expect(reportsLeft("simulation", send(first, false, "simulation").handoff)).toBe(0);
  });
  it("guarda cada relatório, com o CRM do último", () => {
    const first = send(undefined, false, "simulation", "um").handoff;
    const { handoff } = recordReport(first, { text: "dois", crm: [{ field: "budget", verdict: "right" }], review: review(true), phase: "simulation" });
    expect(handoff).toEqual({
      reports: [{ text: "um", ...review(false) }, { text: "dois", ...review(true) }], crm: [{ field: "budget", verdict: "right" }], triedSlotIds: [], slotId: null,
    });
    expect(first.reports).toHaveLength(1);
  });
  it("o último recusado é derrota; um aprovado nunca é", () => {
    const first = send(undefined, false, "simulation");
    expect([first.lost, send(first.handoff, false, "simulation").lost, send(first.handoff, true, "simulation").lost]).toEqual([false, true, false]);
    expect([send(undefined, false, "boss").lost, send(undefined, true, "boss").lost]).toEqual([true, false]);
  });
});

describe("reunião com o closer", () => {
  const WEEKDAYS = ["segunda", "terça", "quarta", "quinta", "sexta"];
  const DAY = 86_400_000;
  const starts = Array.from({ length: 400 }, (_, at) => new Date(Date.UTC(2026, 11, 20) + at * DAY + (at % 24) * 3_600_000).toISOString());
  const localDay = (instant: string) => new Date(new Date(instant).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  const readLabel = (label: string, from: string) => {
    const [, weekday, day, month, hour] = /^([a-zç]+)-feira, (\d\d)\/(\d\d), às (\d{1,2})h$/.exec(label)!;
    const year = Number(from.slice(0, 4)) + (month < from.slice(5, 7) ? 1 : 0);
    const date = `${year}-${month}-${day}`;
    return { weekday, date, period: Number(hour) < 12 ? "manhã" : "tarde", at: `${date}T${hour.padStart(2, "0")}` };
  };
  // The days and periods the sentence names, read from it alone.
  const named = (line: string) => [...line.matchAll(/(segunda|terça|quarta|quinta|sexta) (?:de|à) (manhã|tarde)/g)].map(([, weekday, period]) => `${weekday} ${period}`);

  it("são sempre quatro horários em dias úteis, em ordem, e a fala do lead diz só os dois que servem", () => {
    for (const [at, from] of starts.entries()) for (const seed of [`a${at}`, `b${at}`, `c${at}`]) {
      const { slots, availability } = meetingSlots(seed, from);
      const label = JSON.stringify([from, slots, availability]);
      const today = localDay(from);
      const read = slots.map((slot) => ({ ...slot, ...readLabel(slot.label, today) }));
      expect(slots, label).toHaveLength(4);
      expect(new Set(slots.map(({ id }) => id)).size, label).toBe(4);
      expect(new Set(slots.map((slot) => slot.label)).size, label).toBe(4);
      for (const { date, weekday } of read) {
        expect(date > today, label).toBe(true);
        expect((new Date(`${date}T12:00:00Z`).getTime() - new Date(`${today}T12:00:00Z`).getTime()) / DAY, label).toBeLessThanOrEqual(12);
        expect(WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay() - 1], label).toBe(weekday);
        expect(["01-01", "12-25"], label).not.toContain(date.slice(5));
      }
      expect(read.map((slot) => slot.at), label).toEqual(read.map((slot) => slot.at).toSorted());
      expect(new Set(read.map(({ date }) => date)).size, label).toBeGreaterThanOrEqual(2);
      expect(new Set(read.map(({ period }) => period)).size, label).toBe(2);
      const fitting = read.filter(({ fits }) => fits).map(({ weekday, period }) => `${weekday} ${period}`);
      expect(fitting, label).toHaveLength(2);
      expect(named(availability), label).toEqual(fitting);
      expect(read.filter(({ weekday, period }) => named(availability).includes(`${weekday} ${period}`)), label).toHaveLength(2);
    }
  });
  it("é o mesmo para a mesma partida, e muda entre partidas", () => {
    expect(meetingSlots("semente", starts[0])).toEqual(meetingSlots("semente", starts[0]));
    const drawn = Array.from({ length: 40 }, (_, at) => meetingSlots(`s${at}`, starts[0]));
    expect(new Set(drawn.map(({ slots }) => slots.map(({ label }) => label).join())).size).toBeGreaterThan(10);
    expect(new Set(drawn.map(({ slots }) => slots.map(({ fits }) => Number(fits)).join(""))).size).toBe(4);
  });
  it("conta os dias pelo horário de São Paulo", () => {
    // Ten at night on a Monday in São Paulo is already Tuesday in UTC.
    const first = Array.from({ length: 40 }, (_, at) => readLabel(meetingSlots(`s${at}`, "2027-03-02T01:00:00Z").slots[0].label, "2027-03-01").date);
    expect(first.toSorted()[0]).toBe("2027-03-02");
    const dateOnly = Array.from({ length: 40 }, (_, at) => readLabel(meetingSlots(`s${at}`, "2027-03-01").slots[0].label, "2027-03-01").date);
    expect(dateOnly.toSorted()[0]).toBe("2027-03-02");
  });
  it("a voz do lead muda com o perfil, e os horários não", () => {
    const voices = (["D", "I", "S", "C"] as const).map((disc) => meetingSlots("semente", starts[0], disc));
    expect(new Set(voices.map(({ availability }) => availability)).size).toBe(4);
    for (const { slots, availability } of voices) {
      expect(slots).toEqual(voices[0].slots);
      expect(named(availability)).toEqual(named(voices[0].availability));
    }
  });

  it("ao recusar um horário, o lead não diz de novo qual serve", () => {
    for (const { busy } of Object.values(MEETING_REPLIES)) expect(busy).not.toMatch(/segunda|terça|quarta|quinta|sexta|manhã|tarde|\d/);
  });

  const { slots } = meetingSlots("semente", starts[0]);
  it("acha o horário pelo texto exato que está na mensagem", () => {
    for (const slot of slots) expect(findSlot(`Fechado! Fica marcado: ${slot.label}. Pode ser?`, slots)).toEqual(slot);
  });
  it("sem horário da lista, ou com mais de um, não acha nenhum", () => {
    expect(findSlot("Pode ser domingo?", slots)).toBeNull();
    expect(findSlot(slots[0].label.replace(/às .*/, "às 23h"), slots)).toBeNull();
    expect(findSlot(`${slots[0].label} ou ${slots[1].label}`, slots)).toBeNull();
  });
  it("o horário certo marca a reunião, e cada tentativa errada é contada", () => {
    const handoff = { reports: [], crm: [], triedSlotIds: [], slotId: null };
    const wrong = slots.find(({ fits }) => !fits)!;
    const right = slots.find(({ fits }) => fits)!;
    const once = bookSlot(handoff, wrong);
    expect(once).toEqual({ ...handoff, triedSlotIds: [wrong.id] });
    expect(bookSlot(once, wrong).triedSlotIds).toEqual([wrong.id, wrong.id]);
    expect(bookSlot(once, right)).toEqual({ ...once, slotId: right.id });
    expect(handoff.triedSlotIds).toEqual([]);
  });
});

describe("o que a conversa aceita na passagem", () => {
  const { slots, availability } = meetingSlots("semente", "2027-03-01T15:00:00Z");
  const turn = { message: "", phase: "simulation" as const, meeting: { slots, availability }, handoff: undefined };
  const sent = (count: number) => ({ reports: Array.from({ length: count }, () => ({ text: "x", approved: false, notice: "Aviso" })), crm: [], triedSlotIds: [], slotId: null });
  it("um relatório, enquanto sobrar envio", () => {
    expect([0, 1, 2].map((count) => handoffAccepts({ ...turn, kind: "diagnosis", handoff: sent(count) }))).toEqual([true, true, false]);
    expect(handoffAccepts({ ...turn, kind: "diagnosis", phase: "boss", handoff: sent(1) })).toBe(false);
    expect(handoffAccepts({ ...turn, kind: "message", handoff: sent(2) })).toBe(true);
  });
  it("um horário só, e da lista", () => {
    const schedule = (message: string) => handoffAccepts({ ...turn, kind: "schedule", message });
    expect([slots[0].label, `${slots[0].label} ou ${slots[1].label}`, "quando você quiser"].map(schedule)).toEqual([true, false, false]);
    expect(handoffAccepts({ ...turn, kind: "schedule", message: slots[0].label, meeting: undefined })).toBe(false);
  });
});

describe("rótulos dos campos", () => {
  it("cada campo do nível tem um rótulo próprio, e os outros níveis continuam com os seus", () => {
    const labels = HANDOFF_FIELDS.map((field) => getCrmFieldLabel(field, 5));
    expect(new Set(labels).size).toBe(HANDOFF_FIELDS.length);
    expect(getCrmFieldLabel("notes", 5)).not.toBe(getCrmFieldLabel("notes"));
    expect(getCrmFieldLabel("notes", 4)).toBe(getCrmFieldLabel("notes"));
    expect(getCrmFieldLabel("company", 5)).toBe(getCrmFieldLabel("company"));
  });
});
