import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { claimsNoHurry } from "@/helpers/game/lead-line";
import { EMPTY_SALE } from "@/helpers/game/opportunity";
import { deniesPurchase } from "@/helpers/game/opportunity-record";
import { criteriaInWords, missesNumber, owedClues, reserveOfferReading, reserveProblemClues, reserveProfileTurn } from "@/helpers/game/opportunity-reserve";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { simulateSaleTurn } from "@/lib/ai/opportunity-turn";
import { buildAdminActor } from "./support/actors";
import { negotiation } from "./support/negotiation";
import { buildJourney } from "./support/simulation";
import type { IcpCriteria, SimulationHistoryMessage } from "@/types/domain";
import type { DiagnosisStage, IcpCriterionRef, IcpScenarioFacts, PedagogyScenario, SaleProgress } from "@/types/pedagogy";

// With a healthy AI the server steps in only when the lead denies the case or leaves a clear question without its answer. These are the
// everyday lines of four companies, and no rule may touch them.
const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));

const COMPANIES = {
  computers: ["Revenda ou distribuidor buscando preço de atacado", "Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas"],
  used: ["Quer computador usado", "Só precisa de conserto"],
  dentist: ["Quer atendimento só pelo convênio", "Orçamento abaixo de R$ 500", "Precisa de atendimento no mesmo dia"],
  gym: ["Mora a mais de 10 km da academia", "Menor de 16 anos", "Quer treinar só de madrugada"],
  agency: ["Faturamento abaixo de R$ 30 mil", "Quer resultado em menos de 30 dias", "Não tem equipe comercial"],
};
type Company = keyof typeof COMPANIES;
const SIZE: IcpCriteria["size"] = { label: "vendedores", minimum: 5 };
const icpOf = (company: Company): IcpScenarioFacts => ({
  criteria: { segments: ["B2B", "B2C"], size: company === "agency" ? SIZE : null, redFlags: COMPANIES[company] }, segment: "B2C", size: company === "agency" ? 8 : null, failing: null,
  answers: { budget: "R$ 1.300", delivery: "14 dias" },
});
const clue = (stage: DiagnosisStage, fact: string) => ({ id: stage, stage, fact, topic: "", question: `Pergunta ${stage}?`, decisive: true });
const leadCase = {
  complaint: "Não consegue trabalhar direito.", request: "ajuda", requestFits: true, need: "resolver", reason: "", closing: { ready: "", closed: "Preciso sair." },
  clues: [clue("today", "Uso todo dia, no trabalho e em casa."), clue("obstacle", "Isso acontece quase toda semana.")],
};
const scenarioOf = (company: Company): PedagogyScenario => ({
  ...createPedagogyScenario({ seed: "natural", levelId: 4, phase: "boss", tenantConfig: demoTenantConfig, contact: { name: "Renata Lima", role: "Head" } }),
  icp: icpOf(company), leadCase, negotiation: { ...negotiation, offer: { product: "pacote", price: 1400, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" }, conditions: [{ id: "w", text: "garantia de 90 dias" }, { id: "d", text: "entrega em até 48 horas" }, { id: "p", text: "parcelamento em até 10x sem juros" }], answerId: "w" },
  sale: { facts: { budget: 1300, decider: "a família, em conjunto", deadlineDays: 14 }, objectionLine: "Passou do que eu pensava." },
});

const usage = { inputTokens: 10, outputTokens: 5 };
const persona = buildSimulationPersonaContext({ seed: "natural", levelId: 4, phase: "boss", lead: buildLeadIdentity({ seed: "natural", levelId: 4 }) });
const admission = (model: string) => ({ turnId: "turn", attemptId: crypto.randomUUID(), model });
const say = (role: SimulationHistoryMessage["role"], content: string): SimulationHistoryMessage => ({ role, content });
const problem: SaleProgress = { moment: "problem", gate: null, startedAt: { profile: 0, problem: 0 } };
const offer: SaleProgress = { moment: "offer", gate: null, startedAt: { profile: 0, problem: 0, offer: 0 } };

// The healthy AI: it reads nothing about the criteria and answers with `reply`.
async function answers(sale: SaleProgress, company: Company, message: string, reply: string, earlier: string[] = []) {
  const history = [say("user", "Oi!"), say("assistant", "Tudo certo?"), ...earlier.flatMap((line) => [say("user", "Certo."), say("assistant", line)])];
  generate.mockResolvedValueOnce({ usage, output: sale.moment === "profile" ? { asked: [], decision: "none", reason: "none", respectful: true }
    : { acknowledged: "", asked: "none", askedQuote: "", offered: [], discount: "", confrontation: "", promised: "", tone: "respectful", price: "none" } });
  stream.mockImplementation(({ system }: { system: string }) => {
    const output = system.includes("disclosures deve listar") ? { leadReplyText: reply, disclosures: [], purchase: { quote: "", topic: "other", tone: "stated", use: "not-said" } } : { question: "", leadReplyText: reply, toldClues: [] };
    return { partialOutputStream: (async function* () { /* no partials */ })(), output: Promise.resolve(output), totalUsage: Promise.resolve(usage) };
  });
  const scenario = scenarioOf(company);
  const journey = buildJourney({ currentLevel: 4, phase: "boss" });
  const { evaluation, diagnosis } = await simulateSaleTurn({
    turnId: "turn", sessionId: "s", kind: "message", message, phase: "boss", journey, scenario, history, personaContext: persona, leadName: "Renata Lima", sale,
    input: { tenant: demoTenant, tenantConfig: demoTenantConfig, user: demoUsers[1], journey, levelId: 4, phase: "boss", sessionId: "s", message, sourceTurnId: "turn", scenario, confirmedHistory: history,
      previousEvidence: [], diagnosis: EMPTY_DIAGNOSIS_PROGRESS, negotiation: { ...EMPTY_NEGOTIATION_PROGRESS, messages: 1 }, turnKind: "message" },
  }, { actor: buildAdminActor(), preadmitted: admission("primary"), admitFallback: async (model) => admission(model), admitIdeas: async (model) => admission(model) });
  return { line: evaluation.leadReplyText, model: evaluation.modelUsed, facts: evaluation.disclosedFactIds ?? [], told: diagnosis?.toldClues.map(({ clueId }) => clueId) ?? [] };
}
const untouched = (line: string) => ({ line, model: "primary", facts: [], told: [] });

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("perfil: a resposta boa da IA fica", () => {
  it.each<[Company, string, string]>([
    ["computers", "O que acontece quando você precisa usar o computador?", "Ele trava e eu perco o que estava fazendo."],
    ["computers", "Você já perdeu dinheiro por causa desse problema?", "Já perdi prazo por causa disso, sim."],
    ["computers", "Como você prefere pagar?", "Prefiro no cartão."],
    ["computers", "Sem pressa, me conta para que você usa o computador?", "Uso para editar vídeo."],
    ["computers", "Quer que eu explique como funciona a entrega?", "Quero, sim."],
    ["computers", "Posso te mandar um orçamento por aqui?", "Pode mandar."],
    ["computers", "Quando você precisa trabalhar, o que ele faz?", "Fica lento e esquenta."],
    ["computers", "Quanto você costuma gastar com conserto?", "Nem sei dizer, varia muito."],
    ["computers", "Já perdeu algum prazo por causa disso?", "Perdi, no mês passado."],
    ["computers", "O computador aguenta até quando?", "Acho que não passa deste mês."],
    ["used", "O que acontece com o seu computador?", "Ele desliga sozinho no meio do trabalho."],
    ["dentist", "Você já fez atendimento com a gente?", "Ainda não, seria a primeira vez."],
    ["dentist", "Que dia fica melhor para o atendimento?", "Na sexta de manhã eu consigo."],
    ["dentist", "Você sente dor quando precisa mastigar?", "Sinto, mais do lado direito."],
    ["gym", "O que você quer treinar?", "Quero ganhar massa e melhorar o fôlego."],
    ["gym", "Você já treinou em alguma academia antes?", "Já, só que parei faz tempo."],
    ["computers", "Isso é ruim para você ou para a empresa?", "Para os dois, na verdade."],
    ["computers", "Quem usa mais, você ou a sua empresa?", "Eu uso mais."],
    ["agency", "Quem na sua equipe cuida disso?", "Eu e mais uma pessoa do marketing."],
    ["agency", "Como é a rotina da sua equipe hoje?", "Corrida, cada um faz um pouco de tudo."],
    ["agency", "O que mais trava os vendedores?", "A falta de contato novo."],
    ["agency", "Como está o resultado das campanhas?", "Caiu bastante nos últimos meses."],
  ])("%s: “%s” / “%s”", async (company, message, reply) => expect(await answers(EMPTY_SALE, company, message, reply)).toEqual(untouched(reply)));

  it.each<[string, IcpCriterionRef[]]>([
    ["Quanto você quer gastar?", ["redFlag:1"]], ["Quanto você pretende investir por máquina?", ["redFlag:1"]], ["Qual o valor máximo que você pode pagar?", ["redFlag:1"]], ["Qual é o orçamento que você tem por máquina?", ["redFlag:1"]],
    ["E o seu orçamento, qual é?", ["redFlag:1"]], ["Tem alguma verba separada para isso?", ["redFlag:1"]], ["Em que prazo você precisa receber os equipamentos?", ["redFlag:2"]], ["Precisa dele para quando?", ["redFlag:2"]],
    ["Para quando você precisa?", ["redFlag:2"]], ["Quando você precisa receber?", ["redFlag:2"]], ["Qual é o prazo ideal para você?", ["redFlag:2"]], ["Quanto quer gastar, e para quando precisa?", ["redFlag:1", "redFlag:2"]],
    ["É para uso pessoal ou para a sua empresa?", ["segment"]], ["Para uso pessoal ou para a sua empresa?", ["segment"]], ["É para empresa ou para você?", ["segment"]], ["É para usar ou para revender?", ["redFlag:0"]],
  ])("a pergunta clara sobre a compra soma ao que a IA leu: %s", (message, refs) => expect(criteriaInWords(message, icpOf("computers"))).toEqual(refs));

  it.each<[Company, string]>([["computers", "O que acontece quando você precisa usar o computador?"], ["dentist", "O que te incomoda no seu sorriso?"], ["gym", "Qual é o problema com os horários?"], ["agency", "O que acontece com as campanhas hoje?"]])(
    "sem IA, quem pergunta do problema ouve a queixa (%s)", (company, message) => expect(reserveProfileTurn({ message, scenario: scenarioOf(company) })?.leadReplyText).toBe("Não consigo trabalhar direito."));
});

describe("problema: conversa e cortesia não contam o caso", () => {
  const lines: Array<[string, string]> = [
    ["Posso te perguntar uma coisa antes?", "Pode sim."], ["Você gostaria que eu te ligasse?", "Prefiro por aqui mesmo."], ["Posso te mandar um áudio se não for incômodo?", "Pode, eu escuto daqui a pouco."],
    ["Pode se sentir à vontade pra me contar, tá bom?", "Tá bom, vou contando aos poucos."], ["Como você gostaria de pagar?", "Prefiro no cartão."], ["Espera, deixa eu entender, tudo bem?", "Tudo bem, claro."],
    ["Isso é importante, pode me dar um minuto?", "Claro, fico por aqui."], ["Antes de continuar, tudo bem por aí?", "Tudo bem, pode continuar."], ["Seu nome é Renata, certo? Gostaria de confirmar.", "Isso, Renata."],
    ["Não gostaria de te incomodar, mas posso perguntar mais?", "Pode, fica à vontade."], ["Entendi o que está acontecendo. Quem cuida das redes?", "Um rapaz que trabalha comigo."], ["Mudou alguma coisa no seu horário?", "Mudou, agora eu saio mais tarde."],
    ["Desculpa incomodar, você ainda está aí?", "Estou, sim."], ["Qual jogo trava mais?", "O Cyberpunk, é o pior."], ["Há quanto tempo você não faz uma limpeza?", "Uns dois anos, por aí."], ["O que você quer treinar?", "Quero focar em perna e costas."],
    ["Vocês já fizeram anúncio no Instagram?", "Fizemos um, no começo do ano."], ["Posso te fazer umas perguntas sobre o que acontece?", "Claro, pode fazer."],
  ];
  it.each(lines)("“%s” / “%s”", async (message, reply) => expect(await answers(problem, "computers", message, reply)).toEqual(untouched(reply)));

  it("sem IA, a cortesia também não rende fato", () => {
    const facts = (message: string) => reserveProblemClues({ message, progress: EMPTY_DIAGNOSIS_PROGRESS, leadCase }).length;
    expect(["Posso te perguntar uma coisa antes?", "Você gostaria que eu te ligasse?", "Posso te mandar um áudio se não for incômodo?", "Tudo bem por aí?"].map(facts)).toEqual([0, 0, 0, 0]);
  });

  it.each<[string, DiagnosisStage[]]>([
    ["Queria que você me contasse o que acontece.", ["obstacle"]], ["Qual é o problema, exatamente?", ["obstacle"]], ["Quero entender melhor o que acontece, pode ser?", ["obstacle"]], ["O que mais te incomoda no seu sorriso?", ["obstacle"]], ["Desde quando isso acontece?", ["obstacle"]],
    ["Isso te atrapalha com que frequência?", ["obstacle"]], ["Você poderia me contar o que está acontecendo?", ["obstacle"]], ["O que ele faz de errado?", ["obstacle"]], ["O que te fez procurar a gente agora?", ["obstacle"]], ["Ele dá conta do trabalho?", ["obstacle"]],
    ["Me conta: como vocês trabalham hoje, com quais máquinas?", ["today"]], ["Como é hoje?", ["today"]], ["E como está isso hoje em dia?", ["today"]], ["Como funciona o atendimento de vocês atualmente?", ["today"]], ["Como você faz hoje quando precisa disso?", ["today"]], ["Hoje, como vocês resolvem isso?", ["today"]],
    ["Para que você usa o que tem hoje?", ["today"]], ["Quais programas você usa?", ["today"]], ["O que você mais usa no computador?", ["today"]],
    // Typed by the owner of the product on 2026-12-27.
    ["O uso seria mais para trabalho ou para jogos? Se puder citar programas específicos, isso ajuda nossos especialistas", ["today"]], ["Perfeito, seu PC costuma travar ou apenas fica lento quando usa esses programas?", ["obstacle"]], ["Entendi, faz muito tempo que isso acontece?", ["obstacle"]],
    ["Você vai usar mais para trabalho ou para jogo? Se me disser os programas, já penso na máquina certa.", ["today"]], ["Photoshop o dia todo pesa mesmo. O seu PC trava ou só fica lento?", ["obstacle"]],
  ])("a pergunta clara continua achando a etapa: %s", (message, stages) => expect(owedClues({ message, told: new Set(), leadCase }).map(({ stage }) => stage)).toEqual(stages));
});

describe("fala nova com palavras já ditas não é repetição", () => {
  it.each<[string, string, string]>([
    ["Qual jogo trava mais?", "Meu computador trava quando jogo Cyberpunk, é o pior.", "Meu computador trava quando jogo."],
    ["Que programa você usa?", "Meu computador trava quando abro o AutoCAD.", "Meu computador trava quando abro projetos."],
    ["Você usa sozinha?", "Não, meus filhos também usam para rodar jogos em alta resolução.", "Não consigo rodar jogos em alta resolução."],
    ["É o seu notebook?", "É o notebook do trabalho, que trava no meio do projeto.", "Meu notebook trava no meio do projeto."],
    ["Dói de que lado?", "Dói do lado direito, quando mastigo alguma coisa dura.", "Dói quando mastigo alguma coisa."],
    ["Qual dente é?", "É o dente do fundo que dói quando tomo gelado.", "Meu dente dói quando tomo gelado."],
    ["Qual joelho?", "O joelho direito dói quando eu corro na esteira.", "Meu joelho dói quando eu corro."],
    ["Em que horário você consegue?", "Consigo treinar de manhã, antes do trabalho.", "Quero treinar, só que falta tempo por causa do trabalho."],
    ["Qual campanha caiu mais?", "A campanha do Instagram trouxe menos cliente este mês.", "A campanha trouxe menos cliente."],
    ["Quem cuida disso?", "Quem cuida das redes sociais da empresa é um rapaz que trabalha comigo.", "Ninguém cuida das redes sociais da empresa."],
  ])("“%s” / “%s”", async (message, reply, earlier) => expect(await answers(problem, "computers", message, reply, [earlier])).toEqual(untouched(reply)));

  it("quando os modelos só repetem, fica a primeira fala, e não um fato que ninguém perguntou", async () => {
    const line = "Trabalho com projetos de engenharia para clientes de fora.";
    expect(await answers(problem, "computers", "Que monitor é?", line, [line])).toEqual(untouched(line));
    expect((await answers(EMPTY_SALE, "computers", "Tem mais alguém aí?", line, [line])).line).toBe(line);
  });
});

describe("confirmar com as palavras da pergunta não é copiar", () => {
  const lines: Array<[string, string]> = [
    ["Então ele trava quando você abre o jogo, é isso?", "É isso, ele trava quando abre o jogo."], ["Você quer que ele rode sem travar no meio do trabalho?", "Quero que ele rode sem travar no meio do trabalho."],
    ["Se o computador travar no meio do trabalho você perde o que estava fazendo?", "Perco o que estava fazendo no meio do trabalho, sim."], ["Entendi, então o computador trava bem na hora do trabalho.", "Isso, trava bem na hora do trabalho mesmo."],
    ["A dor aparece mais de noite, na hora de dormir?", "Aparece mais de noite, na hora de dormir."], ["Dói quando você toma alguma coisa gelada ou só quando mastiga?", "Só quando tomo alguma coisa gelada, quando mastiga menos."],
    ["Você consegue treinar três vezes por semana depois do trabalho?", "Consigo treinar três vezes por semana depois do trabalho."], ["Seu joelho dói quando você corre na esteira?", "Dói, quando corro na esteira o joelho dói."],
    ["Vocês fazem as postagens por conta própria, sem ninguém de fora?", "Fazemos as postagens por conta própria, sem ninguém de fora."], ["O site de vocês recebe visita, mas ninguém pede proposta?", "Recebe visita, mas ninguém pede proposta."],
  ];
  it.each(lines)("“%s” / “%s”", async (message, reply) => {
    expect(await answers(problem, "computers", message, reply)).toEqual(untouched(reply));
    expect((await answers(offer, "computers", message, reply)).line).toBe(reply);
  });

  it.each(["Como te falei na mensagem anterior, ele trava muito.", "Sim, foi o que eu disse na minha fala anterior.", "Trabalho com inteligência artificial, mas não tenho um computador bom.", "Ela falou isso (mensagem do meu irmão).", "Guardei tudo aqui (nota fiscal e caixa)."])(
    "falar de uma mensagem não é escrever sobre o texto: %s", async (reply) => expect((await answers(problem, "computers", "E o que mais?", reply)).line).toBe(reply));
});

describe("dinheiro e tempo que não negam a compra", () => {
  const denies = (line: string) => deniesPurchase(line, scenarioOf("computers"), ["E aí?"]);
  it.each([
    "Passou uns R$ 100 do que eu queria gastar.", "Se sair por R$ 140 por mês eu consigo.", "Já perdi uns 500 reais em conserto.", "Meu último custou R$ 2.000 e não durou nada.", "Perco umas 2 horas por dia esperando o arquivo chegar.",
    "Faz 3 dias que travou e preciso que chegue logo uma solução.", "Chego em casa e em 2 horas de jogo ele já desliga.", "Da última vez a entrega demorou 30 dias.",
    "Paguei R$ 300 em outra clínica e a dor voltou.", "Só consigo receber vocês depois das 18h.", "Faz 6 meses que não vou ao dentista.",
    "Paguei 6 meses de academia e fui por 2.", "Chego do trabalho às 19 horas.", "Gastei R$ 3 mil em anúncio no ano passado e não veio ninguém.", "Cobro R$ 200 por projeto.", "Posso gastar R$ 1.300.", "Preciso receber em 14 dias.",
  ])("aceita: %s", (line) => expect(denies(line)).toBe(false));
  it.each(["Uns R$ 4.500 por máquina.", "Posso gastar R$ 900.", "Meu orçamento é de 3 mil reais.", "Passou uns R$ 700 do que eu queria.", "Se sair por R$ 900 por mês eu consigo.", "Preciso receber em 3 dias.", "Se chegar em 30 dias está bom.", "O prazo é de 2 dias."])(
    "recusa: %s", (line) => expect(denies(line)).toBe(true));
  it.each(["Não tenho pressa de decidir a clínica.", "Pode me explicar com calma?", "Posso esperar você na recepção?", "Quero treinar sem pressa de levantar peso.", "É urgente, estou com dor.", "Não posso esperar mais um mês sem cliente.", "O professor explica sem pressa.", "Gosto de olhar tudo com calma antes de fechar.", "Não posso aguardar tanto.", "Estou com pressa, sim."])(
    "não toma por falta de pressa na entrega: %s", (line) => expect(claimsNoHurry(line, scenarioOf("computers"))).toBe(false));
});

describe("o número do caso dito de outro jeito", () => {
  const icp = icpOf("computers");
  it.each([
    ["red-flag:1", "Uns mil e trezentos."], ["red-flag:1", "Posso ir até 1300 reais."], ["red-flag:1", "Cerca de 1,3 mil."], ["red-flag:1", "R$ 1.300,00, no máximo."], ["red-flag:1", "No limite, 1300."], ["red-flag:1", "Separei mil e trezentos reais para o tratamento."],
    ["red-flag:2", "Em duas semanas está ótimo."], ["red-flag:2", "Daqui a 14 dias."], ["red-flag:2", "Até quatorze dias."], ["red-flag:2", "Quero começar em 14 dias."], ["red-flag:2", "Umas duas semanas, por aí."], ["red-flag:2", "14."],
  ])("%s: %s", (factId, line) => expect(missesNumber(line, factId, icp)).toBe(false));
});

describe("proposta sem IA: condição só com oferta de verdade", () => {
  const offered = (message: string) => reserveOfferReading(message, scenarioOf("computers").negotiation!).offered.map(({ conditionId }) => conditionId);
  it.each([
    "Poxa, comprar sem garantia dá medo mesmo.", "Infelizmente a gente não consegue te passar garantia nenhuma.", "Essa parte de garantia eu não posso prometer.", "Entendo, ninguém quer pagar e ficar sem garantia.", "Entendo sua preocupação com a entrega em 48 horas.",
    "Imagino, parcelar no cartão com outras compras pesa.", "Infelizmente não posso parcelar em 10x.", "Não posso te prometer entrega em 48 horas.", "Garantia é mesmo uma coisa que faz diferença.", "Nem garantia nem parcelamento eu consigo.",
    "A garantia te preocupa?", "Sei que esperar a entrega cansa.",
  ])("não oferece: %s", (message) => expect(offered(message)).toEqual([]));
  it.each<[string, string[]]>([
    ["Aqui você tem garantia de 90 dias.", ["w"]], ["Eu te dou garantia.", ["w"]], ["A garantia é de 90 dias.", ["w"]], ["Consigo entregar em 48 horas.", ["d"]], ["Parcelo em 10x sem juros.", ["p"]], ["Posso parcelar em até 10 vezes sem juros.", ["p"]],
    ["Não se preocupe, você tem garantia de 90 dias.", ["w"]], ["Temos garantia de 90 dias e entrega em até 48 horas.", ["w", "d"]], ["E se eu te der garantia de 90 dias?", ["w"]], ["Oferecemos parcelamento sem juros.", ["p"]],
  ])("oferece: %s", (message, ids) => expect(offered(message)).toEqual(ids));
});
