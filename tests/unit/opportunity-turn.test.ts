import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { MAX_NEGOTIATION_MESSAGES, MAX_SELLER_QUESTIONS, PEDAGOGY_RUBRICS, QUALIFIED_REPLIES, SALE_IS_CONVINCED, SALE_RESERVE_LINES, WRONGLY_QUALIFIED_REPLIES, LEAD_BEFORE_OFFER } from "@/constants/pedagogy";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { redFlagQuestion } from "@/helpers/game/level-one-feedback";
import { buildLevelOneIntroduction } from "@/helpers/game/level-one-progress";
import { reserveSaleVoice } from "@/helpers/ai/opportunity-prompts";
import { reserveOfferReading } from "@/helpers/game/opportunity-reserve";
import { EMPTY_SALE } from "@/helpers/game/opportunity";
import { buildSaleSkeleton, withVoice } from "@/helpers/game/opportunity-case";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { classifyLevelOneIntents, generateLevelOneReply } from "@/lib/ai/level-one";
import { simulateLevelThreeTurn } from "@/lib/ai/level-three-turn";
import { askedStages } from "@/helpers/game/seller-question";
import { simulateLevelTwoTurn } from "@/lib/ai/level-two-turn";
import { simulateSaleTurn, type SaleTurnInput } from "@/lib/ai/opportunity-turn";
import { AiUsageError } from "@/lib/ai/usage-error";
import { simulationEvaluationSchema } from "@/lib/validation/simulation";
import { buildAdminActor } from "./support/actors";
import { negotiation } from "./support/negotiation";
import { buildJourney } from "./support/simulation";
import type { SimulationHistoryMessage, SimulationInput, UserJourney } from "@/types/domain";
import type {
  AssessmentEvidence, DiagnosisProgress, DiagnosisStage, IcpScenarioFacts, LevelOneIntents, NegotiationProgress, NegotiationReading, PedagogyScenario, SaleProgress,
} from "@/types/pedagogy";
import type { ArenaPhase, TurnKind } from "@/types/simulation";

// The matches from before the impact have these two stages, and still end by them.
type SaleStage = Exclude<DiagnosisStage, "impact">;

const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
// Short enough for a test to wait for it.
vi.mock("@/constants/ai", async (original) => ({ ...await original<typeof import("@/constants/ai")>(), SALE_REPLY_DEADLINE_MS: 60 }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));
// The code of each level is the real one, watched to see who received the message.
vi.mock("@/lib/ai/level-one", async (original) => {
  const real = await original<typeof import("@/lib/ai/level-one")>();
  return { ...real, classifyLevelOneIntents: vi.fn(real.classifyLevelOneIntents), generateLevelOneReply: vi.fn(real.generateLevelOneReply) };
});
vi.mock("@/lib/ai/level-two-turn", async (original) => {
  const real = await original<typeof import("@/lib/ai/level-two-turn")>();
  return { ...real, simulateLevelTwoTurn: vi.fn(real.simulateLevelTwoTurn) };
});
vi.mock("@/lib/ai/level-three-turn", async (original) => {
  const real = await original<typeof import("@/lib/ai/level-three-turn")>();
  return { ...real, simulateLevelThreeTurn: vi.fn(real.simulateLevelThreeTurn) };
});

const usage = { inputTokens: 10, outputTokens: 5 };
const actor = buildAdminActor();
const user = demoUsers[1];
const persona = buildSimulationPersonaContext({ seed: "n4-turn", levelId: 4, phase: "simulation", lead: buildLeadIdentity({ seed: "n4-turn", levelId: 4 }) });
const disc = persona.persona.disc;
const OBJECTION_LINE = "Gostei, só que passou um pouco do que eu tinha pensado.";
const icp: IcpScenarioFacts = { criteria: { segments: ["B2B"], size: null, redFlags: ["Orçamento abaixo de R$ 800"] }, segment: "B2B", size: null, failing: null, answers: { budget: "R$ 1.450", delivery: "14 dias" } };
const clue = (id: SaleStage, fact: string) => ({ id, stage: id, fact, topic: `Tema ${id}`, question: `Pergunta ${id}?`, decisive: true });
const FACTS = {
  today: "Uso o computador para editar vídeos de casamento.",
  obstacle: "Ele trava quase toda semana no meio do trabalho.",
};
const scenario: PedagogyScenario = {
  ...createPedagogyScenario({ seed: "n4-turn", levelId: 4, phase: "simulation", tenantConfig: demoTenantConfig, contact: { name: "Renata Lima", role: "Head" } }),
  icp,
  leadCase: {
    complaint: "Meu computador não dá conta.", request: "um computador", requestFits: true, need: "um computador para trabalho pesado", reason: "O atual trava.",
    clues: [clue("today", FACTS.today), clue("obstacle", FACTS.obstacle)],
    closing: { ready: "", closed: "Vou ter que sair agora. Obrigado pela conversa." },
  },
  negotiation,
  sale: { facts: { budget: 1450, decider: "Eu decido", deadlineDays: 14 }, objectionLine: OBJECTION_LINE },
};
const outsideProfile: PedagogyScenario = { ...scenario, icp: { ...icp, failing: "redFlag:0" } };

const say = (role: SimulationHistoryMessage["role"], content: string): SimulationHistoryMessage => ({ role, content });
const exchanges = (count: number, name = "perfil") => Array.from({ length: count }, (_, index) => [say("user", `${name} ${index + 1}?`), say("assistant", `resposta de ${name} ${index + 1}`)]).flat();
const opening = say("assistant", "Oi! Meu computador não dá conta do meu trabalho.");
const profileHistory = [opening, ...exchanges(3)];
const PROBLEM_AT = profileHistory.length;
const inProblem: SaleProgress = { moment: "problem", gate: null, startedAt: { profile: 0, problem: PROBLEM_AT } };
const problemHistory = [...profileHistory, ...exchanges(2, "problema")];
const OFFER_AT = problemHistory.length;
const inOffer: SaleProgress = { moment: "offer", gate: null, startedAt: { profile: 0, problem: PROBLEM_AT, offer: OFFER_AT } };
const offerExchange = [say("user", "Segue a proposta."), say("assistant", OBJECTION_LINE)];
const offerHistory = [...problemHistory, ...offerExchange];
const deciding: SaleProgress = { ...EMPTY_SALE, gate: "decide" };
const readyToOffer: SaleProgress = { ...inProblem, gate: "send-offer" };

type Overrides = {
  kind?: TurnKind; message?: string; sale?: SaleProgress; history?: SimulationHistoryMessage[]; levelId?: 4 | 5; phase?: ArenaPhase; journey?: Partial<UserJourney>;
  scenario?: PedagogyScenario; evidence?: AssessmentEvidence[]; diagnosis?: DiagnosisProgress; negotiation?: NegotiationProgress; turnId?: string;
};
function turnOf({ turnId = "turn-1", kind = "message", message = "Pode me contar mais?", sale = EMPTY_SALE, history = profileHistory, levelId = 4, phase = "simulation", ...rest }: Overrides = {}): SaleTurnInput {
  const journey = buildJourney({ currentLevel: levelId, phase, ...rest.journey });
  const played = rest.scenario ?? scenario;
  const input: SimulationInput = {
    tenant: demoTenant, tenantConfig: demoTenantConfig, user, journey, levelId, phase, sessionId: "n4-session", message, sourceTurnId: turnId, scenario: played,
    confirmedHistory: history, previousEvidence: rest.evidence ?? [], diagnosis: rest.diagnosis ?? EMPTY_DIAGNOSIS_PROGRESS, negotiation: rest.negotiation ?? EMPTY_NEGOTIATION_PROGRESS,
    turnKind: kind,
    // The action reads no intents from a button.
    ...(kind === "qualify" || kind === "disqualify" ? { intents: { asked: [], decision: "none" as const, reason: "none" as const, respectful: true } } : {}),
  };
  return { turnId, sessionId: "n4-session", kind, message, phase, journey, scenario: played, history, personaContext: persona, leadName: "Renata Lima", input, sale };
}

const admission = (model: string) => ({ turnId: "turn-1", attemptId: crypto.randomUUID(), model });
// Each admission is its own stub, so a swapped argument changes which one is called.
const options = () => ({ actor, preadmitted: admission("primary"), admitFallback: vi.fn(async (model: string) => admission(model)), admitIdeas: vi.fn(async (model: string) => admission(model)) });

const streamed = (output: Record<string, unknown>) => ({
  partialOutputStream: (async function* () { /* no partials */ })(), output: Promise.resolve(output), totalUsage: Promise.resolve(usage),
});
const asks = (asked: LevelOneIntents["asked"], decision: LevelOneIntents["decision"] = "none") => generate.mockResolvedValueOnce({ output: { asked, decision, reason: "none", respectful: true }, usage });
const SEGMENT = { factId: "customer-segment", state: "confirmed", quote: "Somos uma empresa" };
const BUDGET = { factId: "red-flag:0", state: "denied", quote: "podemos gastar R$ 1.500" };
const leadTells = (leadReplyText: string, disclosures: Array<typeof SEGMENT> = []) => stream.mockReturnValueOnce(streamed({ leadReplyText, disclosures, purchase: { quote: "", topic: "other", tone: "stated", use: "not-said" } }));
const observed = (criterionId: string, factIds: string[]): AssessmentEvidence => ({ id: `earlier:${criterionId}:observed`, criterionId, sourceTurnId: "earlier", kind: "observed", ruleVersion: "pedagogy-v2", factIds });
const segmentKnown = [observed("n1.segment-confirmed", ["customer-segment"])];

const told = (stages: SaleStage[], questions = 2): DiagnosisProgress => ({ ...EMPTY_DIAGNOSIS_PROGRESS, questions, toldClues: stages.map((clueId) => ({ clueId, quote: FACTS[clueId] })) });
const leadAnswers = (leadReplyText = "Certo.", toldClues: Array<{ clueId: string; quote: string }> = []) => stream.mockReturnValueOnce(streamed({ question: "", leadReplyText, toldClues }));
// Any moment asks for the lead's line, each with its own strict schema: a field of the other one would refuse every answer.
const spoken = (system: string, leadReplyText: string) => streamed(system.includes("disclosures deve listar")
  ? { leadReplyText, disclosures: [], purchase: { quote: "", topic: "other", tone: "stated", use: "not-said" } }
  : { question: "", leadReplyText, toldClues: [] });
const ideas = (messages: string[]) => generate.mockResolvedValueOnce({ output: { options: messages.map((message) => ({ hook: "fio", message })) }, usage });

const judged = (reading: Partial<NegotiationReading> = {}) => generate.mockResolvedValueOnce({
  output: { acknowledged: "", asked: "none", askedQuote: "", offered: [], discount: "", confrontation: "", promised: "", ...reading,
    // The AI names the tone and the subject before the excerpts, which count only with the worst of them.
    tone: reading.confrontation ? "attacks" : "respectful", price: reading.discount ? "offers-discount" : "none" }, usage,
});
const confirmed = () => generate.mockResolvedValueOnce({ output: { why: "", confirmed: true }, usage });
const reasonKnown: NegotiationProgress = {
  ...EMPTY_NEGOTIATION_PROGRESS, messages: 3, acknowledged: { quote: "Entendo", at: 1 }, told: { sign: { quote: negotiation.sign, at: 2 }, reason: { quote: negotiation.reason, at: 3 } },
};
const RIGHT_OFFER = "Garantia de 2 anos com troca em 48 horas";
const criteria = (evidence: AssessmentEvidence[] | undefined) => (evidence ?? []).filter((item) => item.kind === "observed").map((item) => item.criterionId);

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("profile moment", () => {
  it("is read and answered by the code of level one, with the reserved call paying for the reading", async () => {
    asks(["segment"]);
    leadTells("Somos uma empresa pequena.", [SEGMENT]);
    const admits = options();
    const result = await simulateSaleTurn(turnOf(), admits);
    expect(classifyLevelOneIntents).toHaveBeenCalledWith(expect.objectContaining({ levelId: 1 }), expect.objectContaining({ preadmitted: admits.preadmitted }));
    expect(vi.mocked(generateLevelOneReply).mock.calls[0][0]).toMatchObject({ levelId: 1, intents: { asked: ["segment"] } });
    expect(admits.admitIdeas).toHaveBeenCalledExactlyOnceWith("primary");
    expect(admits.admitFallback).not.toHaveBeenCalled();
    expect(simulateLevelTwoTurn).not.toHaveBeenCalled();
    expect(simulateLevelThreeTurn).not.toHaveBeenCalled();
    expect(result.evaluation).toMatchObject({ leadReplyText: "Somos uma empresa pequena.", disclosures: [{ factId: "customer-segment", quote: "Somos uma empresa" }], gameOver: false, levelCompleted: false, telemetryVerbs: [] });
    expect(result.evaluation.techniqueIdentified).toBe(PEDAGOGY_RUBRICS[4].technique);
    expect(criteria(result.evidence)).toContain("n1.segment-confirmed");
    expect(result.revealedFactIds).toContain("customer-segment");
    expect(result.sale).toEqual(EMPTY_SALE);
    for (const other of ["diagnosis", "negotiation"]) expect(result).not.toHaveProperty(other);
    expect(() => simulationEvaluationSchema.parse(result.evaluation)).not.toThrow();
  });

  it.each(["Uns R$ 4.500 por máquina.", "Preciso receber em 3 dias."])("refuses a number that is not the one of the case, and the next model answers: %s", async (wrong) => {
    asks(["redFlag:0"]);
    leadTells(wrong);
    leadTells("Hoje podemos gastar R$ 1.450.");
    expect((await simulateSaleTurn(turnOf(), options())).evaluation).toMatchObject({ leadReplyText: "Hoje podemos gastar R$ 1.450.", modelUsed: "fallback" });
  });

  it("lets the lead repeat a number the seller has just said", async () => {
    asks(["redFlag:0"]);
    leadTells("Não, dá para passar de R$ 800.");
    expect((await simulateSaleTurn(turnOf({ message: "Precisa ficar abaixo de R$ 800?" }), options())).evaluation.modelUsed).toBe("primary");
  });

  it("asks for the decision once every criterion is known, even when two are answered at once", async () => {
    asks(["segment", "redFlag:0"]);
    leadTells("Somos uma empresa e podemos gastar R$ 1.500.", [SEGMENT, BUDGET]);
    expect((await simulateSaleTurn(turnOf(), options())).sale).toEqual(deciding);
  });

  it("adds what the lead tells now to what it told before", async () => {
    asks(["redFlag:0"]);
    leadTells("Hoje podemos gastar R$ 1.500.", [BUDGET]);
    expect((await simulateSaleTurn(turnOf({ evidence: segmentKnown }), options())).sale.gate).toBe("decide");
  });

  // Both came from real models: the budget was read as the size of the team, and the lead said it did not know.
  it.each([
    ["Qual é o orçamento que você tem por máquina?", "size", "Não tenho orçamento definido por máquina.", "red-flag:0", "Posso gastar R$ 1.450."],
    ["É para uso pessoal ou para a sua empresa?", "segment", "Ainda não sei informar esse detalhe.", "customer-segment", "É para a empresa em que eu trabalho."],
  ] as const)("“%s” always gets its answer, with no other call", async (message, read, stray, factId, answer) => {
    asks([read]);
    leadTells(stray);
    const { evaluation, evidence } = await simulateSaleTurn(turnOf({ message }), options());
    expect(evaluation).toMatchObject({ leadReplyText: answer, disclosedFactIds: [factId], disclosures: [{ factId, quote: answer }], modelUsed: "primary" });
    expect(evaluation.aiFallbackReason).toBeUndefined();
    expect(evidence?.some((item) => item.kind === "observed" && item.factIds.includes(factId))).toBe(true);
    expect(stream).toHaveBeenCalledTimes(1);
  });

  // The reading often lists again what the conversation already has, and the lead then told everything over.
  describe("with the segment already told", () => {
    const again = (stray: string) => { asks(["segment", "redFlag:0"]); leadTells(stray); return simulateSaleTurn(turnOf({ message: "Quanto você quer gastar?", evidence: segmentKnown }), options()); };

    it("says only what is still missing", async () => {
      const { evaluation, evidence } = await again("Ainda não sei informar esse detalhe.");
      expect(evaluation).toMatchObject({ leadReplyText: "Posso gastar R$ 1.450.", disclosedFactIds: ["red-flag:0"] });
      expect(criteria(evidence)).toContain("n1.segment-confirmed");
    });
    it("keeps the reply of the AI when nothing is missing", async () => {
      expect((await again("Pensei em R$ 1.450.")).evaluation.leadReplyText).toBe("Pensei em R$ 1.450.");
    });
  });

  it("keeps the AI's own words when it answers and forgets to list the answer", async () => {
    asks(["redFlag:0"]);
    leadTells("Olha, pensei em R$ 1.450 por máquina.");
    const { evaluation } = await simulateSaleTurn(turnOf({ message: "Quanto você quer gastar?" }), options());
    expect(evaluation).toMatchObject({ leadReplyText: "Olha, pensei em R$ 1.450 por máquina.", disclosedFactIds: ["red-flag:0"] });
  });

  // The lead complained about the seven days of the offer after saying that it was in no hurry.
  it.each([
    ["Em que prazo você precisa receber?", "Precisa de entrega em menos de 48 horas", "Não tenho pressa para receber", "Preciso receber em 14 dias."],
    ["Quanto você quer gastar?", "Orçamento abaixo de R$ 800", "Posso gastar R$ 1.500.", "Posso gastar R$ 1.450."],
  ])("always says the number of the case: %s", async (message, flag, vague, answer) => {
    const asked = { ...scenario, icp: { ...icp, criteria: { ...icp.criteria, redFlags: [flag] } } };
    asks(["redFlag:0"]);
    leadTells(vague, [{ factId: "red-flag:0", state: "denied", quote: vague }]);
    const { evaluation } = await simulateSaleTurn(turnOf({ message, scenario: asked }), options());
    expect(evaluation).toMatchObject({ leadReplyText: answer, disclosedFactIds: ["red-flag:0"], modelUsed: "primary" });
  });

  it.each(["Umas 2 semanas está ótimo.", "Preciso em 14 dias, sem pressa."])("keeps the AI's own way of saying the number: %s", async (reply) => {
    const asked = { ...scenario, icp: { ...icp, criteria: { ...icp.criteria, redFlags: ["Precisa de entrega em menos de 48 horas"] } } };
    asks(["redFlag:0"]);
    leadTells(reply, [{ factId: "red-flag:0", state: "denied", quote: reply }]);
    expect((await simulateSaleTurn(turnOf({ message: "Em que prazo você precisa receber?", scenario: asked }), options())).evaluation.leadReplyText).toBe(reply);
  });

  it("does not take the seller's own question for an answer", async () => {
    const message = "Os equipamentos são para uso próprio, e não para revenda?";
    const answer = "Isso, não vou revender nada.";
    asks(["redFlag:0"]);
    leadTells(message, [{ factId: "red-flag:0", state: "denied", quote: message }]);
    leadTells(answer, [{ factId: "red-flag:0", state: "denied", quote: answer }]);
    const played = { ...scenario, icp: { ...icp, criteria: { ...icp.criteria, redFlags: ["Revenda ou distribuidor"] } } };
    expect((await simulateSaleTurn(turnOf({ message, scenario: played }), options())).evaluation).toMatchObject({ leadReplyText: answer, modelUsed: "fallback" });
  });

  it("says its complaint again to who asks about the problem, and never out of nowhere", async () => {
    const complaint = "Meu computador antigo não dá conta do meu trabalho.";
    const history = [say("assistant", complaint), ...exchanges(1)];
    asks([]);
    leadTells(complaint);
    expect((await simulateSaleTurn(turnOf({ history, message: "Qual é o problema mesmo?" }), options())).evaluation.leadReplyText).toBe(complaint);
    asks([]);
    leadTells(complaint);
    leadTells("Tranquilo por aqui.");
    expect((await simulateSaleTurn(turnOf({ history, message: "Como foi o seu dia?" }), options())).evaluation.leadReplyText).toBe("Tranquilo por aqui.");
  });

  it("answers the introduction of the button with a written line, the same for the whole attempt and with no AI", async () => {
    const introduce = async (id: string) => {
      const admits = options();
      const { evaluation, sale } = await simulateSaleTurn(turnOf({ message: buildLevelOneIntroduction({ leadName: "Renata", seller: { name: "David", company: "Cernify" } }), history: [opening], scenario: { ...scenario, id } }), admits);
      expect(sale).toEqual(EMPTY_SALE);
      expect(evaluation.aiFallbackReason).toBeUndefined();
      for (const call of [generate, stream, admits.admitFallback, admits.admitIdeas]) expect(call).not.toHaveBeenCalled();
      return evaluation.leadReplyText;
    };
    const lines = await Promise.all(Array.from({ length: 30 }, (_, index) => introduce(`partida-${index}`)));
    expect(new Set(lines)).toEqual(new Set(SALE_RESERVE_LINES[disc].introduced));
    expect(await introduce("partida-3")).toBe(lines[3]);
  });

  it("answers a criterion asked together with the ready introduction", async () => {
    asks(["segment"]);
    leadTells("Somos uma empresa pequena.", [SEGMENT]);
    const message = "Oi, Renata! É para empresa? Para te indicar a melhor opção, posso fazer algumas perguntas rápidas?";
    expect((await simulateSaleTurn(turnOf({ message, history: [opening] }), options())).evaluation.leadReplyText).toBe("Somos uma empresa pequena.");
  });

  // The introduction is the first message, so the tenth question is the eleventh one.
  it.each([[MAX_SELLER_QUESTIONS - 1, null], [MAX_SELLER_QUESTIONS, "decide"]])("with %i messages sent before this one, the gate is %s", async (sent, gate) => {
    asks([]);
    leadTells("Ainda não pensei nisso.");
    expect((await simulateSaleTurn(turnOf({ history: [opening, ...exchanges(sent)] }), options())).sale.gate).toBe(gate);
  });

  // On 2026-12-27 a lead that edits photos for a company said "games" when asked during the profile.
  it("tells the lead what it uses to a seller who asks for it now, and the stage counts when the problem begins", async () => {
    const message = "Você usa mais para trabalho ou para jogo? Quais programas você usa?";
    const played = { ...scenario, leadCase: { ...scenario.leadCase!, routine: FACTS.today } };
    asks([]);
    leadTells("Edito vídeos de casamento no computador.");
    await simulateSaleTurn(turnOf({ message, scenario: played }), options());
    expect(stream.mock.calls[0][0].system).toContain(FACTS.today);
    leadAnswers(FACTS.obstacle, [{ clueId: "obstacle", quote: FACTS.obstacle }]);
    const history = [...profileHistory, say("user", message), say("assistant", "Edito vídeos de casamento no computador.")];
    const sale: SaleProgress = { ...inProblem, startedAt: { profile: 0, problem: history.length } };
    const { diagnosis, sale: after } = await simulateSaleTurn(turnOf({ sale, history, message: "E o que mais te atrapalha?", scenario: played }), options());
    expect(diagnosis?.toldClues.map(({ clueId }) => clueId)).toEqual(["today", "obstacle"]);
    expect(after.gate).toBe("send-offer");
  });

  it("tells the lead its complaint, and none of the details that come later", async () => {
    asks([]);
    leadTells("Meu computador não dá conta.");
    await simulateSaleTurn(turnOf({ message: "O que está acontecendo?" }), options());
    const { system } = stream.mock.calls[0][0];
    expect(system).toContain(scenario.leadCase!.complaint);
    for (const detail of Object.values(FACTS)) expect(system).not.toContain(detail);
  });

  // With the complaint always in the instructions, the lead said it after every answer.
  it.each(["Quanto você pretende investir por máquina?", "Entendo o problema, Renata. É para uso pessoal ou para a sua empresa?"])("does not bring the complaint to a question about something else: %s", async (message) => {
    asks([]);
    leadTells("Certo.");
    await simulateSaleTurn(turnOf({ message }), options());
    expect(stream.mock.calls[0][0].system).not.toContain(scenario.leadCase!.complaint);
  });

  it("only warns about a decision written before the buttons", async () => {
    asks([], "disqualify");
    leadTells("Poxa, por quê?");
    const { evaluation, sale } = await simulateSaleTurn(turnOf({ message: "Não atendemos você." }), options());
    expect(evaluation).toMatchObject({ gameOver: false, levelOne: { decisionNotice: "incomplete", earlyDecision: "disqualify" } });
    expect(sale).toEqual(EMPTY_SALE);
  });

  it("refuses to run without live AI", async () => {
    vi.stubEnv("AI_LIVE_MODE", "false");
    await expect(simulateSaleTurn(turnOf(), options())).rejects.toThrow("requires live AI");
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("decision buttons", () => {
  const pressed = (kind: TurnKind, overrides: Overrides = {}) => {
    const admits = options();
    return { admits, turn: simulateSaleTurn(turnOf({ kind, sale: deciding, evidence: segmentKnown, ...overrides }), admits) };
  };
  const expectNoAi = ({ admits }: ReturnType<typeof pressed>) => {
    for (const call of [generate, stream, admits.admitFallback, admits.admitIdeas]) expect(call).not.toHaveBeenCalled();
  };

  it("moves a lead that fits to the problem, answered in the voice of its profile", async () => {
    const press = pressed("qualify");
    const result = await press.turn;
    expectNoAi(press);
    expect(result.evaluation).toMatchObject({ leadReplyText: QUALIFIED_REPLIES[disc], gameOver: false, levelCompleted: false, telemetryVerbs: [], modelUsed: "deterministic-fallback" });
    expect(result.sale).toEqual({ moment: "problem", gate: null, startedAt: { profile: 0, problem: PROBLEM_AT + 2 } });
    expect(criteria(result.evidence)).toEqual(expect.arrayContaining(["n1.segment-confirmed", "n1.decision-qualify", "n4.fit-decision"]));
    expect(result.evaluation.evidenceIds).toContain("turn-1:n4.fit-decision:observed");
    expect(() => simulationEvaluationSchema.parse(result.evaluation)).not.toThrow();
  });

  it("wins the simulation when the lead outside the profile is turned away", async () => {
    const press = pressed("disqualify", { scenario: outsideProfile });
    const result = await press.turn;
    expectNoAi(press);
    expect(result.evaluation).toMatchObject({ gameOver: false, telemetryVerbs: ["won-simulation"] });
    expect(criteria(result.evidence)).toContain("n4.fit-decision");
  });

  it.each([["qualify", outsideProfile], ["disqualify", scenario]] as const)("loses on the wrong button (%s) and explains the right decision", async (kind, played) => {
    const { evaluation, evidence } = await pressed(kind, { scenario: played }).turn;
    expect(evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-simulation"], failureCodes: expect.arrayContaining(["violated:fit-decision"]) });
    expect(evaluation.feedback).not.toBe("");
    expect(criteria(evidence)).toContain(`n1.decision-${kind}`);
    expect(criteria(evidence)).not.toContain("n4.fit-decision");
  });

  it("does not invite questions in the last line of a lost attempt", async () => {
    const { evaluation } = await pressed("qualify", { scenario: outsideProfile }).turn;
    expect(evaluation.leadReplyText).toBe(WRONGLY_QUALIFIED_REPLIES[disc]);
  });

  it("unlocks the challenge by the wins of level four", async () => {
    const play = async (consecutiveSimulationWins: number) => (await pressed("disqualify", { scenario: outsideProfile, journey: { consecutiveSimulationWins } }).turn).evaluation.bossUnlocked;
    expect([await play(1), await play(2)]).toEqual([false, true]);
  });
});

describe("problem moment", () => {
  it("is played by level two with the messages of the moment only", async () => {
    leadAnswers();
    await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory }), options());
    expect(vi.mocked(simulateLevelTwoTurn).mock.calls[0][0]).toMatchObject({ kind: "message", history: problemHistory.slice(PROBLEM_AT), progress: EMPTY_DIAGNOSIS_PROGRESS });
    expect(classifyLevelOneIntents).not.toHaveBeenCalled();
    expect(simulateLevelThreeTurn).not.toHaveBeenCalled();
  });

  it("counts the first question, because the seller already introduced themselves", async () => {
    leadAnswers();
    const first = await simulateSaleTurn(turnOf({ sale: inProblem }), options());
    expect(first.diagnosis?.questions).toBe(1);
    leadAnswers();
    const second = await simulateSaleTurn(turnOf({ sale: inProblem, history: [...profileHistory, ...exchanges(1, "problema")], diagnosis: first.diagnosis }), options());
    expect(second.diagnosis?.questions).toBe(2);
  });

  // Level two closes on the tenth question whatever was told; the sale is lost only when a stage is missing.
  it.each([3, MAX_SELLER_QUESTIONS])("lets the offer be sent when the last stage is told on question %i", async (question) => {
    leadAnswers(FACTS.obstacle, [{ clueId: "obstacle", quote: FACTS.obstacle }]);
    const { evaluation, sale, diagnosis, evidence } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, diagnosis: told(["today"], question - 1) }), options());
    expect(sale).toEqual(readyToOffer);
    expect(diagnosis?.moment).toBe("ready");
    expect(evaluation).toMatchObject({ gameOver: false, telemetryVerbs: [], evidenceIds: ["turn-1:n4.need-checked:observed"] });
    expect(evaluation.closingText).toBeUndefined();
    expect(criteria(evidence)).toEqual(["n4.need-checked"]);
  });

  it("is lost on the tenth question with a stage missing", async () => {
    leadAnswers();
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, phase: "boss", diagnosis: told(["today"], MAX_SELLER_QUESTIONS - 1) }), options());
    expect(evaluation).toMatchObject({ gameOver: true, levelCompleted: false, telemetryVerbs: ["lost-boss-fight"], closingText: scenario.leadCase?.closing.closed });
  });

  it.each([
    ["Para que você mais usa o computador?", ["today"]],
    ["Com que frequência isso acontece?", ["obstacle"]],
    ["Para que você usa hoje, e o que mais te atrapalha?", ["today", "obstacle"]],
  ] as Array<[string, SaleStage[]]>)("“%s” always gets its fact, with no other call", async (message, stages) => {
    leadAnswers("A eliminação da lentidão garantiria menor retrabalho nos laudos de Guarulhos.");
    const { evaluation, diagnosis } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, message }), options());
    expect(evaluation).toMatchObject({ leadReplyText: stages.map((stage) => FACTS[stage]).join(" "), modelUsed: "primary" });
    expect(diagnosis?.toldClues.map(({ clueId }) => clueId)).toEqual(stages);
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it("leaves a question about another detail to the AI", async () => {
    leadAnswers("O Valorant é o que mais trava.");
    const { evaluation, diagnosis } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, message: "Qual jogo trava mais?" }), options());
    expect(evaluation.leadReplyText).toBe("O Valorant é o que mais trava.");
    // It still says that the thing crashes, which is the problem of the case.
    expect(diagnosis?.toldClues.map(({ clueId }) => clueId)).toEqual(["obstacle"]);
  });

  it.each([
    ["the seller's message", "Qual monitor você usa para acompanhar esses projetos hoje?"],
    ["a note about the text itself", "Uso um monitor comum. (continuando da frase anterior)"],
    ["a note instead of a line", "Resposta não armazenada."],
    ["a line it has already said", "Trabalho com projetos de engenharia para clientes de fora."],
  ])("refuses %s, and the next model answers", async (_name, stray) => {
    const history = [...profileHistory, say("user", "Você trabalha com o quê?"), say("assistant", "Trabalho com projetos de engenharia para clientes de fora.")];
    leadAnswers(stray);
    leadAnswers("É um de 24 polegadas.");
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history, message: "Qual monitor você usa para acompanhar esses projetos hoje?" }), options());
    expect(evaluation).toMatchObject({ leadReplyText: "É um de 24 polegadas.", modelUsed: "fallback" });
  });

  // Said out of nowhere, before the lead complained about the date of the offer.
  it.each([["profile", {}], ["problem", { sale: inProblem, history: problemHistory }], ["offer", { sale: inOffer, history: offerHistory }]] as Array<[string, Overrides]>)(
    "refuses a lead in no hurry when the case has a date (%s), and the next model answers", async (moment, overrides) => {
      const says = (text: string) => stream.mockImplementationOnce(({ system }: { system: string }) => spoken(system, text));
      if (moment === "profile") asks([]);
      if (moment === "offer") judged();
      says("Tudo bem por aqui, não há pressa.");
      says("Tudo certo por aqui.");
      const { evaluation } = await simulateSaleTurn(turnOf({ ...overrides, phase: "boss", message: "Tudo bem com você?" }), options());
      expect(evaluation).toMatchObject({ leadReplyText: "Tudo certo por aqui.", modelUsed: "fallback" });
    });

  it("may repeat itself to a seller who asks again", async () => {
    leadAnswers(FACTS.obstacle, [{ clueId: "obstacle", quote: FACTS.obstacle }]);
    const history = [...profileHistory, say("user", "O que acontece?"), say("assistant", FACTS.obstacle)];
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history, message: "O que acontece mesmo?", diagnosis: told(["obstacle"]) }), options());
    expect(evaluation).toMatchObject({ leadReplyText: FACTS.obstacle, modelUsed: "primary" });
  });

  it("tells the AI who decides as the lead would say it", async () => {
    leadAnswers();
    const shared = { ...scenario, sale: { ...scenario.sale!, facts: { ...scenario.sale!.facts, decider: "quem está comprando, junto com um irmão" } } };
    await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, phase: "boss", scenario: shared }), options());
    const { system } = stream.mock.calls[0][0];
    expect(system).toContain("Quem decide sou eu, junto com um irmão.");
    expect(system).not.toContain("quem está comprando");
  });

  it("gives nothing for a condition offered before the offer", async () => {
    leadAnswers();
    const result = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, message: `${RIGHT_OFFER}.` }), options());
    expect(result).not.toHaveProperty("negotiation");
    expect(result.sale).toEqual(inProblem);
    expect(result.evaluation).toMatchObject({ gameOver: false, levelCompleted: false, telemetryVerbs: [] });
  });
});

describe("offer button", () => {
  it("is answered with the objection of the case, with no AI, and opens the offer with its own message", async () => {
    const admits = options();
    const result = await simulateSaleTurn(turnOf({ kind: "offer", message: "Segue a proposta.", sale: readyToOffer, history: problemHistory }), admits);
    for (const call of [generate, stream, admits.admitFallback, admits.admitIdeas]) expect(call).not.toHaveBeenCalled();
    expect(result.evaluation).toMatchObject({ leadReplyText: OBJECTION_LINE, gameOver: false, levelCompleted: false, telemetryVerbs: [], modelUsed: "deterministic-fallback" });
    expect(result.sale).toEqual(inOffer);
    expect(() => simulationEvaluationSchema.parse(result.evaluation)).not.toThrow();
  });
});

describe("offer moment", () => {
  const negotiating = (overrides: Overrides = {}) => turnOf({ sale: inOffer, history: offerHistory, negotiation: reasonKnown, message: `${RIGHT_OFFER}.`, ...overrides });

  it("is played by level three with the messages since the offer", async () => {
    judged();
    leadAnswers();
    await simulateSaleTurn(negotiating(), options());
    expect(vi.mocked(simulateLevelThreeTurn).mock.calls[0][0]).toMatchObject({ history: offerExchange, progress: reasonKnown });
    expect(simulateLevelTwoTurn).not.toHaveBeenCalled();
  });

  it("records the real reason as a criterion of level four", async () => {
    const question = "O problema foi com o seu notebook antigo?";
    judged({ asked: "on-target", askedQuote: question });
    leadAnswers(negotiation.reason, [{ clueId: "reason", quote: negotiation.reason }]);
    const result = await simulateSaleTurn(negotiating({ message: question, evidence: segmentKnown, negotiation: { ...reasonKnown, told: { sign: { quote: negotiation.sign, at: 2 } } } }), options());
    expect(criteria(result.evidence)).toEqual(["n1.segment-confirmed", "n4.cause-isolated"]);
    expect(result.evaluation.evidenceIds).toEqual(["turn-1:n4.cause-isolated:observed"]);
    expect(result.sale).toEqual(inOffer);
  });

  it.each([["simulation", { levelCompleted: false, telemetryVerbs: ["won-simulation"] }], ["boss", { levelCompleted: true, telemetryVerbs: ["won-boss-fight", "completed-level"] }]] as const)("wins the %s when the lead is convinced", async (phase, outcome) => {
    judged({ offered: [{ conditionId: negotiation.answerId, quote: RIGHT_OFFER }] });
    leadAnswers();
    const result = await simulateSaleTurn(negotiating({ phase }), options());
    expect(result.evaluation).toMatchObject({ gameOver: false, closingText: negotiation.closing.won, ...outcome });
    expect(result.evaluation.techniqueIdentified).toBe(PEDAGOGY_RUBRICS[4].technique);
    expect(criteria(result.evidence)).toEqual(["n4.response-aligned"]);
    expect(result.negotiation?.convinced).not.toBeNull();
  });

  // The date was told in the profile, before the messages this moment receives.
  it("takes a number the lead told before the offer for the lead's own, and not for a promise", async () => {
    judged({ offered: [{ conditionId: negotiation.answerId, quote: "garantia de 2 anos" }] });
    leadAnswers();
    const result = await simulateSaleTurn(negotiating({ message: "Você disse que precisa em 14 dias, e a garantia de 2 anos já vale na entrega." }), options());
    expect(result.negotiation?.mistakes).toEqual([]);
    expect(result.evaluation.telemetryVerbs).toEqual(["won-simulation"]);
  });

  // The AI answered with an unrelated story, a refusal or "vou pensar", right before the line that accepts the offer.
  it("says a written line when convinced, the same for the whole attempt and with no call for it", async () => {
    const convince = async (id: string, judge: () => void) => {
      judge();
      const { evaluation } = await simulateSaleTurn(negotiating({ scenario: { ...scenario, id } }), options());
      expect(evaluation.telemetryVerbs).toEqual(["won-simulation"]);
      return evaluation;
    };
    const reads = () => judged({ offered: [{ conditionId: negotiation.answerId, quote: RIGHT_OFFER }] });
    const lines: string[] = [];
    for (let index = 0; index < 30; index += 1) {
      const evaluation = await convince(`partida-${index}`, reads);
      // What the turn spent is the reading of the message.
      expect(evaluation).toMatchObject({ modelUsed: "primary", promptTokens: usage.inputTokens, completionTokens: usage.outputTokens });
      expect(evaluation.aiFallbackReason).toBeUndefined();
      lines.push(evaluation.leadReplyText);
    }
    expect(stream).not.toHaveBeenCalled();
    expect(new Set(lines)).toEqual(new Set(SALE_IS_CONVINCED[disc]));
    generate.mockRejectedValue(new Error("down"));
    expect((await convince("partida-3", () => undefined)).leadReplyText).toBe(lines[3]);
  });

  it("knows a number the lead made up while telling the problem", async () => {
    const history = [...profileHistory, say("user", "Faz quanto tempo?"), say("assistant", "Uns 3 anos, mais ou menos."), ...offerExchange];
    judged({ offered: [{ conditionId: negotiation.answerId, quote: "garantia de 2 anos" }] });
    leadAnswers();
    const sale = { ...inOffer, startedAt: { ...inOffer.startedAt, offer: PROBLEM_AT + 2 } };
    const result = await simulateSaleTurn(negotiating({ sale, history, message: "Depois de 3 anos assim, a garantia de 2 anos te deixa em paz." }), options());
    expect(result.negotiation?.mistakes).toEqual([]);
    expect(result.evaluation.telemetryVerbs).toEqual(["won-simulation"]);
  });

  const heard: NegotiationProgress = { ...EMPTY_NEGOTIATION_PROGRESS, messages: 1, acknowledged: { quote: "Entendo", at: 1 } };
  it.each([
    ["a discount before the real reason", "early-discount", { discount: "Te dou um desconto" }, "Te dou um desconto."], ["an argument", "confrontation", { confrontation: "Que bobagem" }, "Que bobagem."],
  ] as const)("%s ends the challenge and only warns in the simulation", async (_name, kind, reading, message) => {
    const mistake = async (phase: ArenaPhase) => {
      judged(reading);
      confirmed();
      leadAnswers();
      if (phase === "simulation") ideas(["O que te preocupa?"]);
      return simulateSaleTurn(negotiating({ phase, message, negotiation: heard }), options());
    };
    const challenge = await mistake("boss");
    expect(challenge.evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-boss-fight"], failureCodes: [`violated:${kind}`], closingText: negotiation.closing.lost });
    const simulation = await mistake("simulation");
    expect(simulation.evaluation).toMatchObject({ gameOver: false, telemetryVerbs: [], failureCodes: [`violated:${kind}`] });
    expect(simulation.negotiation).toMatchObject({ mistakes: [{ kind }], notice: expect.any(String) });
    expect(simulation.sale).toEqual(inOffer);
  });

  it("is lost on the last message without convincing", async () => {
    judged();
    leadAnswers();
    const { evaluation } = await simulateSaleTurn(negotiating({ message: "Entendo.", negotiation: { ...reasonKnown, messages: MAX_NEGOTIATION_MESSAGES - 1 } }), options());
    expect(evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-simulation"] });
  });

  it("keeps the sale of level five going when the lead is convinced", async () => {
    judged({ offered: [{ conditionId: negotiation.answerId, quote: RIGHT_OFFER }] });
    leadAnswers();
    const { evaluation, sale } = await simulateSaleTurn(negotiating({ levelId: 5 }), options());
    expect(sale).toMatchObject({ moment: "handoff", gate: "report" });
    expect(evaluation).toMatchObject({ gameOver: false, levelCompleted: false, telemetryVerbs: [] });
  });
});

describe("models of the lead's lines", () => {
  const WEAK = ["groq/openai/gpt-oss-20b", "cloudflare/zai-org/glm-4.7-flash", "vercel/nvidia/nemotron-3.5-lightning-free"];
  const calledBy = (mock: typeof generate) => mock.mock.calls.map(([request]) => request.model);
  beforeEach(() => models.mockReturnValue([...WEAK, "nvidia/nemotron-3.5-super-vl"].map((name) => ({ name, model: name }))));

  it("leaves the weak ones to the reading of the message", async () => {
    asks(["segment"]);
    leadTells("Somos uma empresa pequena.", [SEGMENT]);
    await simulateSaleTurn(turnOf(), { ...options(), preadmitted: undefined });
    expect(calledBy(generate)).toEqual([WEAK[0]]);
    expect(calledBy(stream)).toEqual(["nvidia/nemotron-3.5-super-vl"]);
  });

  it("says the written line when the good ones fail", async () => {
    stream.mockImplementation(() => { throw new Error("down"); });
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, phase: "boss" }), { ...options(), preadmitted: admission("nvidia/nemotron-3.5-super-vl") });
    expect(calledBy(stream)).toEqual(["nvidia/nemotron-3.5-super-vl"]);
    expect(evaluation).toMatchObject({ leadReplyText: FACTS.today, aiFallbackReason: "live-ai-provider-or-schema-error" });
  });

  it("starts with the model the turn has reserved, even if another one came to the front meanwhile", async () => {
    models.mockReturnValue(["nvidia/other", "nvidia/nemotron-3.5-super-vl"].map((name) => ({ name, model: name })));
    leadAnswers();
    const admits = { ...options(), preadmitted: admission("nvidia/nemotron-3.5-super-vl") };
    await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, phase: "boss" }), admits);
    expect(calledBy(stream)).toEqual(["nvidia/nemotron-3.5-super-vl"]);
    expect(admits.admitFallback).not.toHaveBeenCalled();
  });

  it("does not keep the player waiting for a model that hangs", async () => {
    models.mockReturnValue(["nvidia/slow", "nvidia/next"].map((name) => ({ name, model: name })));
    stream.mockImplementation(({ abortSignal }: { abortSignal: AbortSignal }) => {
      const cut = new Promise<never>((_resolve, reject) => abortSignal.addEventListener("abort", () => reject(new Error("cut"))));
      cut.catch(() => undefined);
      return { partialOutputStream: (async function* () { await cut; yield {}; })(), output: cut, totalUsage: cut };
    });
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, phase: "boss" }), { ...options(), preadmitted: admission("nvidia/slow") });
    expect(calledBy(stream)).toEqual(["nvidia/slow"]);
    expect(evaluation.leadReplyText).toBe(FACTS.today);
  });
});

describe("models that hang while reading the message", () => {
  it.each([["profile", { message: "Quanto você quer gastar?" }, "Posso gastar R$ 1.450."], ["offer", { sale: inOffer, history: offerHistory, message: "Entendo. O que te preocupa?" }, negotiation.sign]] as Array<[string, Overrides, string]>)(
    "gives up together with all of them, and reads the words (%s)", async (_moment, overrides, line) => {
      models.mockReturnValue(Array.from({ length: 11 }, (_, index) => ({ name: `slow-${index}`, model: `slow-${index}` })));
      generate.mockImplementation(({ abortSignal }: { abortSignal: AbortSignal }) => new Promise((_resolve, reject) => abortSignal.addEventListener("abort", () => reject(new Error("cut")))));
      const { evaluation } = await simulateSaleTurn(turnOf({ ...overrides, phase: "boss" }), { ...options(), preadmitted: admission("slow-0") });
      expect(evaluation.leadReplyText).toBe(line);
      expect(generate).toHaveBeenCalledTimes(1);
    });
});

// The match of 2026-12-27 that got stuck at level four: the lead told the problem and what it lost, and nothing was marked.
describe("the problem by the same rules as level two", () => {
  const clue = (stage: DiagnosisStage, fact: string, question: string) => ({ id: `${stage}-1`, stage, fact, topic: "", question, decisive: true });
  const leadCase = { ...scenario.leadCase!, clues: [
    clue("today", "Uso o computador para editar vídeos no Adobe Premiere e jogar alguns títulos no Steam.", "Para que você mais usa o que tem hoje?"),
    clue("obstacle", "O computador trava no meio da edição e demora muito para renderizar.", "O que está dando errado hoje?"),
    clue("impact", "Ontem perdi quase tudo o que havia feito.", "Isso tem atrapalhado muito a sua rotina?"),
  ] };
  const knows = (...stages: DiagnosisStage[]): DiagnosisProgress => ({ ...EMPTY_DIAGNOSIS_PROGRESS, questions: 1, toldClues: stages.map((stage) => ({ clueId: `${stage}-1`, quote: "x" })) });
  const say = async (message: string, reply: string, diagnosis: DiagnosisProgress) => {
    leadAnswers(reply);
    return simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, message, diagnosis, scenario: { ...scenario, leadCase } }), options());
  };

  it("tells the problem to who asks in which moment it happens, and goes on to the impact", async () => {
    const { diagnosis, evaluation, sale } = await say("E em qual momento voce tem problemas, geralmente é no trabalho ou em jogos?", "Ocorre ao editar vídeos no Adobe Premiere.", knows("today"));
    expect(evaluation.leadReplyText).toBe(leadCase.clues[1].fact);
    expect(diagnosis!.toldClues.map(({ clueId }) => clueId)).toEqual(["today-1", "obstacle-1"]);
    expect(sale.gate).toBeNull();
    expect(evaluation.levelTwo!.ideas!.every((idea) => askedStages(idea, { impact: true }).has("impact"))).toBe(true);
  });
  it("lets the offer be sent when the lead tells the problem and what it lost in its own words", async () => {
    const { diagnosis, evaluation, sale } = await say("Entendi, quando não da problema seu PC desliga e você perde o trabalho ou ele só trava e vocẽ consegue recuperar o trabalho realizado?", "Ele trava, mas não consigo recuperar o que havia feito.", knows("today"));
    expect(evaluation.leadReplyText).toBe("Ele trava, mas não consigo recuperar o que havia feito.");
    expect(diagnosis!.toldClues.map(({ clueId }) => clueId)).toEqual(["today-1", "obstacle-1", "impact-1"]);
    expect(sale).toEqual(readyToOffer);
  });
  it("waits for the impact, and tells it to who only comments on the problem", async () => {
    expect((await say("Qual versão do Premiere?", "É a de 2025.", knows("today", "obstacle"))).sale.gate).toBeNull();
    const { evaluation, sale } = await say("Poxa, que chato isso.", "Pois é.", knows("today", "obstacle"));
    expect(evaluation.leadReplyText).toBe(leadCase.clues[2].fact);
    expect(sale).toEqual(readyToOffer);
  });
  it("does not accept a proposal before that", async () => {
    const { evaluation } = await say("Posso te mandar uma proposta?", "Pode sim, fico no aguardo!", knows("today"));
    expect(evaluation.leadReplyText).toBe(LEAD_BEFORE_OFFER[persona.persona.disc]);
  });
});

describe("ideas", () => {
  it("are not asked for in the offer of level five, which shows none", async () => {
    judged();
    leadAnswers();
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inOffer, history: offerHistory, message: "Entendo.", levelId: 5, scenario: { ...scenario, levelId: 5 } }), options());
    expect(evaluation.levelTwo).toBeUndefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("ask only for the stage that is missing, with no AI call", async () => {
    for (const [missing, known] of [["obstacle", "today"], ["today", "obstacle"]] as const) {
      leadAnswers();
      const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, diagnosis: told([known]) }), options());
      const suggested = evaluation.levelTwo!.ideas!;
      expect(suggested.length).toBeGreaterThan(1);
      expect(suggested.every((question) => askedStages(question).has(missing))).toBe(true);
    }
    expect(generate).not.toHaveBeenCalled();
  });

  it.each([[4, "simulation", true], [4, "boss", false], [5, "simulation", false]] as const)("level %i, %s", async (levelId, phase, shown) => {
    leadAnswers();
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inProblem, history: problemHistory, levelId, phase }), options());
    expect(Boolean(evaluation.levelTwo?.ideas?.length)).toBe(shown);
  });
});

describe("when the models fail or stray from the case", () => {
  const down = () => { generate.mockRejectedValue(new Error("down")); stream.mockImplementation(() => { throw new Error("down"); }); };
  type State = Required<Pick<Overrides, "sale" | "history" | "evidence" | "diagnosis" | "negotiation">>;
  const start: State = { sale: EMPTY_SALE, history: [opening], evidence: [], diagnosis: EMPTY_DIAGNOSIS_PROGRESS, negotiation: EMPTY_NEGOTIATION_PROGRESS };
  type Move = [message: string, kind?: TurnKind];
  // Plays the messages one after the other, as the attempt would keep them, until the last one or the end.
  async function play(moves: Move[], overrides: Overrides = {}) {
    let state = start;
    let evaluation: Awaited<ReturnType<typeof simulateSaleTurn>>["evaluation"] | null = null;
    for (const [index, [message, kind]] of moves.entries()) {
      const { evaluation: judged, ...written } = await simulateSaleTurn(turnOf({ ...state, ...overrides, turnId: `turn-${index}`, message, kind }), options());
      expect(() => simulationEvaluationSchema.parse(judged)).not.toThrow();
      state = { ...state, ...written, history: [...state.history, say("user", message), say("assistant", judged.leadReplyText)] };
      evaluation = judged;
      if (judged.gameOver || judged.levelCompleted || judged.telemetryVerbs.length) break;
    }
    return { state, evaluation: evaluation!, moment: `${state.sale.moment}:${state.sale.gate}` };
  }
  const INTRODUCTION: Move = ["Oi, Renata! Aqui é David. Posso fazer algumas perguntas rápidas?"];
  const PROFILE: Move[] = [INTRODUCTION, ["É para empresa ou para você?"], ["E quanto você pensou em gastar?"]];
  const QUALIFY: Move = ["Conseguimos te atender!", "qualify"];
  const PROBLEM: Move[] = [["Você usa mais para trabalho ou para jogo? Quais programas você usa?"], ["E o que acontece quando ele não dá conta?"]];
  const OFFER: Move = ["Segue a proposta.", "offer"];
  const NEGOTIATION: Move[] = [["Entendo, é um valor para pensar com calma. O que te preocupa?"], ["O que aconteceu da última vez?"], [`Aqui você tem ${RIGHT_OFFER.toLowerCase()}.`]];

  it.each([["simulation", ["won-simulation"]], ["boss", ["won-boss-fight", "completed-level"]]] as const)("a good seller plays the whole %s and wins", async (phase, telemetryVerbs) => {
    down();
    expect((await play(PROFILE, { phase })).moment).toBe("profile:decide");
    expect((await play([...PROFILE, QUALIFY, ...PROBLEM], { phase })).moment).toBe("problem:send-offer");
    const { evaluation, state } = await play([...PROFILE, QUALIFY, ...PROBLEM, OFFER, ...NEGOTIATION], { phase });
    expect(evaluation).toMatchObject({ telemetryVerbs, gameOver: false, modelUsed: "deterministic-fallback", aiFallbackReason: "live-ai-provider-or-schema-error" });
    expect(criteria(state.evidence)).toEqual(expect.arrayContaining(["n4.fit-decision", "n4.need-checked", "n4.cause-isolated", "n4.response-aligned"]));
    expect(state.history).toHaveLength(1 + 2 * 10);
  });

  // The questions the panel suggests, about cases built the way the opening builds them.
  it("a good seller wins every case a real company draws", async () => {
    down();
    const tenantConfig = {
      ...demoTenantConfig, market: "Computadores", averageTicket: 1500, commonObjections: ["Preço", "Prazo de entrega", "Preciso pensar", "Não conheço a empresa"], productPainPoints: ["Não consegue trabalhar em alta performance"],
      offerConditions: ["garantia de 90 dias", "parcelamento em até 10x sem juros", "entrega em até 48 horas"],
      icpCriteria: { segments: ["B2B" as const, "B2C" as const], size: null, redFlags: ["Revenda ou distribuidor", "Orçamento abaixo de R$ 800 por máquina", "Precisa de entrega em menos de 48 horas"] },
    };
    for (let index = 0; index < 40; index += 1) {
      const journey = { ...buildJourney({ currentLevel: 4, phase: "boss" }), id: `jornada-${index}`, consecutiveSimulationWins: index % 7 };
      const skeleton = buildSaleSkeleton({ seed: `reserva-${index}`, levelId: 4, phase: "boss", journey, tenantConfig });
      const played = { ...scenario, ...withVoice(skeleton, reserveSaleVoice(skeleton, disc, tenantConfig.market)) };
      const { conditions, answerId, hints } = skeleton.negotiation;
      const { evaluation, state } = await play([
        INTRODUCTION, ["É para uso pessoal ou para a sua empresa?"], ...tenantConfig.icpCriteria.redFlags.map((flag): Move => [redFlagQuestion(flag)]), QUALIFY,
        ...skeleton.leadCase.clues.map(({ question }): Move => [question]), OFFER,
        [hints.acknowledge.split("\n")[0]], [hints.reason.split("\n")[0]], [`Aqui você tem ${conditions.find(({ id }) => id === answerId)!.text}.`],
      ], { phase: "boss", scenario: played });
      expect(evaluation.levelCompleted, state.history.map(({ content }) => content).join("\n")).toBe(true);
    }
  });

  // What the real models did while the main one was out of quota. The message is read right only in the offer.
  it.each([
    ["repeat the seller", (prompt: string) => /<sdr_message>\n([\s\S]*?)\n<\/sdr_message>/.exec(prompt)?.[1] ?? "Não sei."],
    ["do not know", () => "Ainda não sei informar esse detalhe."],
    ["tell another story", () => "O laudo do centro de distribuição em Guarulhos atrasou por causa do monitor."],
  ] as Array<[string, (prompt: string) => string]>)("a good seller wins a whole sale with models that %s", async (_name, line) => {
    generate.mockImplementation(async ({ prompt, system }: { prompt: string; system: string }) => {
      const message = /<(?:sdr|seller)_message>\n([\s\S]*?)\n<\//.exec(prompt)?.[1] ?? "";
      if (system.includes("asked: liste somente")) return { output: { asked: ["size"], decision: "none", reason: "none", respectful: true }, usage };
      if (system.includes("hook:")) return { output: { options: [{ hook: "fio", message: "E o monitor de Guarulhos?" }] }, usage };
      return { output: { ...reserveOfferReading(message, negotiation), tone: "respectful", price: "none" }, usage };
    });
    stream.mockImplementation(({ prompt, system }: { prompt: string; system: string }) => spoken(system, line(prompt)));
    const { evaluation, state } = await play([...PROFILE, QUALIFY, ...PROBLEM, OFFER, ...NEGOTIATION]);
    expect(evaluation.telemetryVerbs, state.history.map(({ content }) => content).join("\n")).toEqual(["won-simulation"]);
    // The models did answer, or the match would prove only what the written lines do when they are down.
    expect(evaluation.modelUsed).toBe("primary");
    expect(state.history.slice(1).filter(({ role }) => role === "assistant").map(({ content }) => content)).toEqual(expect.arrayContaining(["Posso gastar R$ 1.450.", ...Object.values(FACTS), negotiation.sign, negotiation.reason]));
    expect(SALE_IS_CONVINCED[disc]).toContain(evaluation.leadReplyText);
  });

  it("a seller who only pushes loses the offer", async () => {
    down();
    const pushes: Move[] = Array.from({ length: MAX_NEGOTIATION_MESSAGES }, () => ["Vamos fechar? Parcelo em 10 vezes sem juros."]);
    const { evaluation, state } = await play([...PROFILE, QUALIFY, ...PROBLEM, OFFER, ...pushes]);
    expect(evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-simulation"], closingText: negotiation.closing.lost });
    expect(state.negotiation.messages).toBe(MAX_NEGOTIATION_MESSAGES);
  });

  it("a seller who asks nothing loses the problem", async () => {
    down();
    const talk: Move[] = Array.from({ length: MAX_SELLER_QUESTIONS }, () => ["Entendi."]);
    const { evaluation, state } = await play([...PROFILE, QUALIFY, ...talk]);
    expect(evaluation).toMatchObject({ gameOver: true, closingText: scenario.leadCase?.closing.closed });
    expect(state.sale.moment).toBe("problem");
  });

  it("says yes to who asks for permission, and tells no fact for it", async () => {
    down();
    const { evaluation, state } = await play([...PROFILE, QUALIFY, ["Posso te perguntar uma coisa antes?"], ["Você gostaria que eu te ligasse?"], ["Posso te mandar um áudio?"]]);
    expect(SALE_RESERVE_LINES[disc].introduced).toContain(evaluation.leadReplyText);
    expect(state.diagnosis.toldClues).toEqual([]);
  });

  it("does not win the challenge by refusing the right condition", async () => {
    down();
    for (const message of ["Infelizmente a gente não consegue te passar garantia nenhuma.", "Poxa, comprar sem garantia dá medo mesmo.", "Essa parte de garantia eu não posso prometer."]) {
      const { evaluation } = await simulateSaleTurn(turnOf({ sale: inOffer, history: offerHistory, message, phase: "boss", negotiation: reasonKnown }), options());
      expect(evaluation).toMatchObject({ levelCompleted: false, gameOver: false });
    }
  });

  it("a question the lead does not understand is not counted, now or later", async () => {
    down();
    const strange: Move[] = Array.from({ length: MAX_SELLER_QUESTIONS + 2 }, () => ["Você gosta de futebol?"]);
    const { evaluation, moment } = await play([INTRODUCTION, ...strange]);
    expect(evaluation.leadReplyText).toBe(SALE_RESERVE_LINES[disc].askAgain);
    expect(moment).toBe("profile:null");
    const known: Move[] = Array.from({ length: MAX_SELLER_QUESTIONS }, () => ["Quanto você quer gastar?"]);
    expect((await play([INTRODUCTION, ...strange, ...known.slice(1)])).moment).toBe("profile:null");
    expect((await play([INTRODUCTION, ...known.slice(1), strange[0]])).moment).toBe("profile:null");
    expect((await play([INTRODUCTION, ...strange, ...known])).moment).toBe("profile:decide");
  });

  it("answers what the reading of the AI found when only the reply fails", async () => {
    asks(["segment"]);
    stream.mockImplementation(() => { throw new Error("down"); });
    const { evaluation, evidence } = await simulateSaleTurn(turnOf({ message: "Quem vai aproveitar?" }), options());
    expect(evaluation.disclosedFactIds).toEqual(["customer-segment"]);
    expect(criteria(evidence)).toContain("n1.segment-confirmed");
  });

  it("keeps the judge's reading of the offer when only the reply fails", async () => {
    judged({ offered: [{ conditionId: negotiation.answerId, quote: "a gente troca se quebrar" }] });
    stream.mockImplementation(() => { throw new Error("down"); });
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inOffer, history: offerHistory, negotiation: reasonKnown, message: "Fica em paz: a gente troca se quebrar." }), options());
    expect(evaluation.telemetryVerbs).toEqual(["won-simulation"]);
  });

  it("brings the ideas written for the case without asking the AI for them", async () => {
    down();
    const lines = negotiation.hints.reason.split("\n");
    const admits = options();
    const { evaluation } = await simulateSaleTurn(turnOf({ sale: inOffer, history: offerHistory, message: "Entendo." }), admits);
    expect(evaluation.levelTwo?.ideas).toEqual(lines);
    // The judge asked both models; the reply and the ideas asked none.
    expect(generate).toHaveBeenCalledTimes(2);
    expect(admits.admitIdeas).not.toHaveBeenCalled();
  });

  const moments: Array<[string, Overrides]> = [["profile", {}], ["problem", { sale: inProblem, history: problemHistory }], ["offer", { sale: inOffer, history: offerHistory }]];
  it.each(moments)("tells the seller that the monthly limit was reached (%s)", async (_moment, overrides) => {
    down();
    const refused = vi.fn(async () => { throw new AiUsageError("ai-limit-reached"); });
    await expect(simulateSaleTurn(turnOf(overrides), { ...options(), admitFallback: refused, admitIdeas: refused })).rejects.toBeInstanceOf(AiUsageError);
  });
  it.each(moments)("does not answer a message the player cancelled (%s)", async (_moment, overrides) => {
    const controller = new AbortController();
    const cancel = () => { controller.abort(new Error("cancelled")); throw new Error("cancelled"); };
    generate.mockImplementation(cancel);
    stream.mockImplementation(cancel);
    await expect(simulateSaleTurn(turnOf(overrides), { ...options(), abortSignal: controller.signal })).rejects.toThrow();
  });
});
