import { describe, expect, it } from "vitest";
import { NEGOTIATION_IDEAS } from "@/constants/negotiation-ideas";
import { PROBLEM_FACTS } from "@/constants/opportunity-stories";
import { LEAD_ASKS_BACK, LEVEL_ONE_SEGMENT_QUESTION, LEVEL_ONE_SIZE_QUESTION, SALE_IS_CONVINCED, SALE_RESERVE_LINES } from "@/constants/pedagogy";
import { demoTenantConfig } from "@/constants/demo";
import { LEAD_DISC_PROFILES } from "@/constants/personas";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { validatedDisclosureFactIds } from "@/helpers/game/icp-evidence";
import { redFlagQuestion } from "@/helpers/game/level-one-feedback";
import { buildLevelOneIntroduction } from "@/helpers/game/level-one-progress";
import { decideTurn, EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { countedMessages, owedClues, reserveOfferReading, reserveOfferReply, reserveProblemClues, reserveProfileTurn } from "@/helpers/game/opportunity-reserve";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { negotiation as levelThreeCase } from "./support/negotiation";
import type { SimulationHistoryMessage } from "@/types/domain";
import type { DiagnosisStage, IcpScenarioFacts, LeadCase, NegotiationCase, NegotiationProgress, PedagogyScenario } from "@/types/pedagogy";

const FLAGS = ["Revenda ou distribuidor", "Orçamento abaixo de R$ 800", "Precisa de entrega em menos de 48 horas", "Usa sistema próprio de estoque"];
const icp: IcpScenarioFacts = {
  criteria: { segments: ["B2B", "B2C"], size: { label: "vendedores", minimum: 5 }, redFlags: FLAGS }, segment: "B2C", size: 8, failing: null, answers: { budget: "R$ 1.450", delivery: "14 dias" },
};
const clue = (stage: DiagnosisStage, fact: string) => ({ id: `${stage}-1`, stage, fact, topic: "", question: "", decisive: true });
const leadCase: LeadCase = {
  complaint: "Meu computador não dá conta.", request: "ajuda", requestFits: true, need: "um computador", reason: "Trava.",
  clues: [clue("today", "Edito vídeo o dia todo."), clue("obstacle", "Trava toda semana.")], closing: { ready: "", closed: "Preciso sair." },
};
const negotiation: NegotiationCase = {
  ...levelThreeCase, offer: { product: "computador", price: 1600, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" },
  conditions: [{ id: "w", text: "garantia de 90 dias" }, { id: "p", text: "parcelamento em até 10x sem juros" }, { id: "d", text: "entrega em até 48 horas" }], answerId: "w",
};
const scenarioWith = (facts: Partial<IcpScenarioFacts> = {}): PedagogyScenario & { icp: IcpScenarioFacts } => ({
  ...createPedagogyScenario({ seed: "reserva", levelId: 4, phase: "simulation", tenantConfig: demoTenantConfig, contact: { name: "Renata", role: "Head" } }),
  icp: { ...icp, ...facts }, leadCase, negotiation, sale: { facts: { budget: 1450, decider: "a família, em conjunto", deadlineDays: 14 }, objectionLine: "Passou do que eu tinha pensado." },
});
const profile = (message: string, facts?: Partial<IcpScenarioFacts>) => reserveProfileTurn({ message, scenario: scenarioWith(facts) });
const factsOf = (turn: ReturnType<typeof reserveProfileTurn>) => turn?.disclosures.map(({ factId }) => factId);

describe("perfil sem IA", () => {
  it.each([
    ["É para empresa ou para você?", ["customer-segment"]],
    [LEVEL_ONE_SEGMENT_QUESTION, ["customer-segment"]],
    [LEVEL_ONE_SIZE_QUESTION, ["sales-team-size"]],
    ["E quanto você quer gastar?", ["red-flag:1"]],
    ["Precisa dele para quando?", ["red-flag:2"]],
    ["Vai usar ou revender?", ["red-flag:0"]],
    ["Anotado, esse orçamento é tranquilo. Em que prazo você precisa receber?", ["red-flag:2"]],
    ["Quanto quer gastar e em que prazo precisa receber?", ["red-flag:1", "red-flag:2"]],
    ...FLAGS.map((flag, index) => [redFlagQuestion(flag), [`red-flag:${index}`]]),
  ] as Array<[string, string[]]>)("“%s” acha o critério", (message, factIds) => {
    expect(factsOf(profile(message))).toEqual(factIds);
  });

  it.each([["Verba menor que 5000", "Quanto você quer gastar?", "R$ 1.450"], ["Precisa receber em menos de 24 horas", "Precisa para quando?", "14 dias"]])("o critério que o gestor escreveu com outra palavra também responde: %s", (flag, message, value) => {
    const turn = profile(message, { criteria: { ...icp.criteria, redFlags: [flag] } });
    expect(factsOf(turn)).toEqual(["red-flag:0"]);
    expect(turn?.leadReplyText).toContain(value);
  });

  // The same check the answers of the AI go through.
  it.each([null, "redFlag:0", "redFlag:3"] as const)("as respostas dizem a verdade do caso (%s)", (failing) => {
    const segment = failing === "redFlag:0" ? "B2B" : "B2C";
    const scenario = scenarioWith({ failing, segment });
    const asked = ["segment", "size", "redFlag:0", "redFlag:1", "redFlag:2", "redFlag:3"] as const;
    const turn = reserveProfileTurn({ message: "", scenario, asked: [...asked] })!;
    const disclosures = turn.disclosures.map((item) => ({ ...item, state: "unclear" as const }));
    expect(validatedDisclosureFactIds({ scenario, intents: { asked: [...asked], decision: "none", reason: "none", respectful: true }, disclosures, leadReplyText: turn.leadReplyText })).toHaveLength(asked.length);
  });

  it.each(["budget", "delivery"] as const)("sem o número no caso (%s), responde pelo critério e não inventa um", (kind) => {
    const index = kind === "budget" ? 1 : 2;
    const answer = (failing: IcpScenarioFacts["failing"]) => reserveProfileTurn({ message: "", scenario: scenarioWith({ answers: {}, failing }), asked: [`redFlag:${index}`] })!.leadReplyText;
    const [fits, fails] = [answer(null), answer(`redFlag:${index}`)];
    expect(fits).not.toBe(fails);
    expect(`${fits} ${fails}`).not.toMatch(/\d/);
  });

  it("diz a queixa a quem pergunta do problema, sem os detalhes", () => {
    const turn = profile("O que está acontecendo?");
    expect(turn).toEqual({ asked: [], disclosures: [], leadReplyText: leadCase.complaint });
  });

  it("diz em primeira pessoa a queixa que o gestor anotou", () => {
    const scenario = scenarioWith();
    const turn = reserveProfileTurn({ message: "Qual é o problema?", scenario: { ...scenario, leadCase: { ...leadCase, complaint: "Não consegue trabalhar em alta performance." } } });
    expect(turn?.leadReplyText).toBe("Não consigo trabalhar em alta performance.");
  });

  it("fala de si em primeira pessoa quando também decide", () => {
    const scenario = scenarioWith();
    const decided = (decider: string) => reserveProfileTurn({ message: "Quem decide a compra?", scenario: { ...scenario, sale: { ...scenario.sale!, facts: { ...scenario.sale!.facts, decider } } } })?.leadReplyText;
    expect(decided("quem está comprando, junto com um irmão")).toBe("Quem decide sou eu, junto com um irmão.");
    expect(decided("só quem está comprando")).toBe("Quem decide sou eu.");
    expect(decided("a chefia da área")).toBe("Quem decide é a chefia da área.");
  });

  it("diz quem decide", () => expect(profile("Quem decide a compra?")?.leadReplyText).toContain("a família, em conjunto"));

  it.each(["Você gosta de futebol?", "Nosso prazo é ótimo.", buildLevelOneIntroduction({ leadName: "Renata" })])("não responde “%s”", (message) => expect(profile(message)).toBeNull());
});

describe("contagem das perguntas do perfil", () => {
  const say = (role: SimulationHistoryMessage["role"], content: string): SimulationHistoryMessage => ({ role, content });
  it.each(LEAD_DISC_PROFILES)("tira só a pergunta que o lead %s não entendeu", (disc) => {
    const known = [say("user", "Quanto quer gastar?"), say("assistant", "Posso gastar R$ 1.450.")];
    const lost = [say("user", "Curte futebol?"), say("assistant", SALE_RESERVE_LINES[disc].askAgain)];
    expect(countedMessages([say("assistant", "Oi!"), ...lost, ...known, ...lost])).toEqual([say("assistant", "Oi!"), ...known]);
  });
});

describe("problema sem IA", () => {
  const told = (...ids: DiagnosisStage[]) => ({ ...EMPTY_DIAGNOSIS_PROGRESS, toldClues: ids.map((id) => ({ clueId: `${id}-1`, quote: "" })) });
  const answer = (message: string, ...ids: DiagnosisStage[]) => reserveProblemClues({ message, progress: told(...ids), leadCase }).map(({ id }) => id);

  it("a pergunta ampla rende o próximo fato que falta, um por mensagem", () => {
    expect(answer("Me conta mais sobre isso?")).toEqual(["today-1"]);
    expect(answer("Me conta mais sobre isso?", "today")).toEqual(["obstacle-1"]);
    expect(answer("Me conta mais sobre isso?", "today", "obstacle")).toEqual([]);
  });

  const questions = [...PROBLEM_FACTS.today.map(({ question }) => ["today", question]), ...Object.values(PROBLEM_FACTS.obstacle).flat().map(({ question }) => ["obstacle", question])];
  it.each(questions)("a pergunta de %s rende o fato dela: %s", (stage, question) => expect(answer(question)).toEqual([`${stage}-1`]));
  it("perguntas de etapas diferentes na mesma mensagem rendem os fatos de todas", () =>
    expect(answer("Para que você usa hoje? E o que mais te atrapalha?")).toEqual(["today-1", "obstacle-1"]));

  const owed = (message: string) => owedClues({ message, told: new Set(), leadCase }).map(({ stage }) => stage);
  it.each(["Qual jogo trava mais?", "Entendi, isso atrapalha bastante.", "Quando exatamente ele travou pela última vez?", "Qual seria o próximo projeto?", "Qual monitor você considera ideal?", "O que não está funcionando?", "Como você está hoje?", "Como vocês estão hoje?", "Como posso te ajudar hoje?", "Como você quer pagar hoje?", "Como você ficou sabendo da gente hoje?"])("não toma por pergunta de uma etapa: “%s”", (message) => expect(owed(message)).toEqual([]));
  it("“o que aconteceu” sozinho é sobre o problema", () => expect(owed("O que aconteceu com ele?")).toEqual(["obstacle"]));

  // Neither is asked for any more: who has a problem wants to be rid of it, and what was tried before sells nothing.
  it.each(["Você já tentou resolver isso antes? O que aconteceu?", "O que você espera resolver?", "Como você gostaria que ficasse?"])("deixa para a IA o que o caso não conta: “%s”", (message) => expect(owed(message)).toEqual([]));

  it("não conta nada a quem não perguntou", () => expect(answer("Entendi, obrigado.")).toEqual([]));
});

describe("proposta sem IA", () => {
  const read = (message: string) => reserveOfferReading(message, negotiation);
  const offered = (message: string) => read(message).offered.map(({ conditionId }) => conditionId);

  it.each([
    ["Aqui você tem garantia de 90 dias.", ["w"]], ["Parcelo em 10x sem juros para você.", ["p"]], ["Consigo entregar em 48 horas.", ["d"]],
    ["Tem garantia de 90 dias e 10x sem juros.", ["w", "p"]], ["E se eu te der garantia de 90 dias?", ["w"]],
    ["A garantia é importante para você?", []], ["Não temos garantia.", []], ["O que aconteceu?", []],
  ])("“%s” oferece %j", (message, ids) => expect(offered(message)).toEqual(ids));

  it("lê acolhimento e pergunta, com trechos da mensagem", () => {
    expect(read("Entendo, é um valor alto. O que aconteceu?")).toMatchObject({ acknowledged: "Entendo, é um valor alto.", asked: "on-target", askedQuote: "O que aconteceu?" });
    expect(read("Não entendo essa dúvida. Vamos fechar?")).toMatchObject({ acknowledged: "", asked: "none", askedQuote: "" });
  });

  it.each(Object.values(NEGOTIATION_IDEAS).flatMap(({ acknowledge }) => acknowledge))("a ideia do painel acolhe e pergunta: %s", (idea) => {
    const { acknowledged, asked } = read(idea);
    expect(acknowledged).not.toBe("");
    expect(asked).toBe("on-target");
  });
  it.each(Object.values(NEGOTIATION_IDEAS).flatMap(({ reason }) => reason))("a ideia do painel pergunta: %s", (idea) => expect(read(idea).asked).toBe("on-target"));

  const reasonKnown: NegotiationProgress = { ...EMPTY_NEGOTIATION_PROGRESS, messages: 3, acknowledged: { quote: "Entendo", at: 1 }, told: { sign: { quote: "", at: 2 }, reason: { quote: "", at: 3 } } };
  const decide = (message: string, progress = reasonKnown) => decideTurn({ negotiation, progress, reading: read(message), message, phase: "simulation" });
  it("a condição certa vence, e a errada ou com outro número não", () => {
    expect(decide("Aqui você tem garantia de 90 dias.").outcome).toBe("won");
    expect(decide("Parcelo em 10x sem juros.")).toMatchObject({ offer: "wrong", outcome: "active" });
    expect(decide("Aqui você tem garantia de 2 anos.")).toMatchObject({ mistake: { kind: "promise" }, outcome: "active" });
  });

  it.each(LEAD_DISC_PROFILES)("o lead %s fala as frases do caso e não repete a que acabou de dizer", (disc) => {
    const reply = (message: string, progress: NegotiationProgress, said: string[] = []) => reserveOfferReply({ decision: decide(message, progress), progress, negotiation, disc, said, attempt: "partida" });
    const heard = { ...EMPTY_NEGOTIATION_PROGRESS, messages: 1, acknowledged: { quote: "Entendo", at: 1 } };
    expect(reply("O que aconteceu?", heard)).toEqual({ leadReplyText: negotiation.sign, toldQuote: negotiation.sign });
    expect(SALE_IS_CONVINCED[disc]).toContain(reply("Aqui você tem garantia de 90 dias.", reasonKnown).leadReplyText);
    // The goodbye comes right after it, and the AI often writes it with the same words.
    const decision = decide("Aqui você tem garantia de 90 dias.", reasonKnown);
    for (const line of SALE_IS_CONVINCED[disc]) for (const attempt of ["a", "b", "c", "d", "e", "f"]) {
      const closing = { ...negotiation.closing, won: `${line} Pode seguir com a proposta.` };
      expect(reserveOfferReply({ decision, progress: reasonKnown, negotiation: { ...negotiation, closing }, disc, said: [], attempt }).leadReplyText).not.toBe(line);
    }
    expect(reply("Parcelo em 10x sem juros.", reasonKnown).leadReplyText).toBe(LEAD_ASKS_BACK[disc]);
    const said: string[] = [];
    for (let turn = 0; turn < 8; turn += 1) said.push(reply("Vamos fechar?", EMPTY_NEGOTIATION_PROGRESS, said).leadReplyText);
    expect(said.every((line, index) => line !== said[index - 1])).toBe(true);
  });
});
