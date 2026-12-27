import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { MEETING_REPLIES } from "@/constants/handoff";
import { LEAD_IS_CONVINCED, SALE_RESERVE_LINES } from "@/constants/pedagogy";
import { DECIDES_ALONE, SHARED_DECIDERS } from "@/constants/opportunity-stories";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { HANDOFF_FIELDS, meetingSlots } from "@/helpers/game/handoff";
import { reviewCrm } from "@/helpers/game/handoff-review";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { EMPTY_SALE } from "@/helpers/game/opportunity";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { redFlagQuestion } from "@/helpers/game/level-one-feedback";
import { buildSaleSkeleton, withVoice } from "@/helpers/game/opportunity-case";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { reserveSaleVoice } from "@/helpers/ai/opportunity-prompts";
import { simulateSaleTurn, type SaleTurnInput } from "@/lib/ai/opportunity-turn";
import { AiUsageError } from "@/lib/ai/usage-error";
import { simulationEvaluationSchema } from "@/lib/validation/simulation";
import { buildAdminActor } from "./support/actors";
import { buildCrmState, buildJourney } from "./support/simulation";
import type { CrmState, SimulationEvaluation, SimulationHistoryMessage, SimulationInput } from "@/types/domain";
import type { AssessmentEvidence, DiagnosisProgress, DiagnosisStage, HandoffProgress, NegotiationProgress, NegotiationReading, PedagogyScenario, SaleProgress } from "@/types/pedagogy";
import type { ArenaPhase, TurnKind } from "@/types/simulation";

// The matches from before the impact have these two stages, and still end by them.
type SaleStage = Exclude<DiagnosisStage, "impact">;

const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/constants/ai", async (original) => ({ ...await original<typeof import("@/constants/ai")>(), REPORT_JUDGE_DEADLINE_MS: 60 }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));

const usage = { inputTokens: 10, outputTokens: 5 };
const actor = buildAdminActor();
const persona = buildSimulationPersonaContext({ seed: "n5-turn", levelId: 5, phase: "simulation", lead: buildLeadIdentity({ seed: "n5-turn", levelId: 5 }) });
const disc = persona.persona.disc;
const FACTS = {
  today: "Jogo Valorant quase toda noite, no meu quarto.",
  obstacle: "Ele trava quase toda semana, e eu sempre perco um tempão.",
};
const clue = (stage: SaleStage) => ({ id: `${stage}-1`, stage, fact: FACTS[stage], topic: `Tema ${stage}`, question: `Pergunta ${stage}?`, decisive: true });
const REASON = "O último que comprei deu problema em poucas semanas, e ninguém quis resolver.";
const OBJECTION_LINE = "Gostei da proposta, só que R$ 1.700 fica pesado para mim.";
const meeting = meetingSlots("n5-turn", "2027-03-01T15:00:00Z", disc);
const [right, wrong] = [true, false].map((fits) => meeting.slots.find((slot) => slot.fits === fits)!);
const scenario: PedagogyScenario = {
  ...createPedagogyScenario({ seed: "n5-turn", levelId: 5, phase: "simulation", tenantConfig: demoTenantConfig, contact: { name: "Renata Lima", role: "Cliente" } }),
  icp: { criteria: { segments: ["B2B", "B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800"] }, segment: "B2C", size: null, failing: null, answers: { budget: "R$ 1.500", delivery: "14 dias" } },
  leadCase: {
    complaint: "Não consegue rodar jogos em alta resolução.", request: "ajuda com computadores", requestFits: true, need: "Não consegue rodar jogos em alta resolução", reason: Object.values(FACTS).join(" "),
    clues: [clue("today"), clue("obstacle")], closing: { ready: "", closed: "Preciso sair agora." },
  },
  negotiation: {
    offer: { product: "computador gamer", price: 1700, payment: "à vista ou em até 3 vezes no cartão", delivery: "em até 7 dias úteis" },
    conditions: [{ id: "c1", text: "garantia de 90 dias" }, { id: "c2", text: "parcelamento em até 10x sem juros" }, { id: "c3", text: "entrega em até 48 horas" }],
    fictional: false, objection: "Preço", routine: "Jogo à noite, depois do trabalho.", sign: "Já passei raiva com isso antes.", reason: REASON, literal: false, answerId: "c1",
    hints: { acknowledge: "O que você imaginava?", reason: "Como foi da última vez?" }, closing: { won: "Pode seguir com a proposta.", lost: "Fica para depois." },
  },
  sale: { facts: { budget: 1500, decider: SHARED_DECIDERS.B2C[0], deadlineDays: 14 }, objectionLine: OBJECTION_LINE, meeting },
};

const say = (role: SimulationHistoryMessage["role"], content: string): SimulationHistoryMessage => ({ role, content });
const OPENING = say("assistant", "Oi, tudo bem? Não consigo rodar jogos em alta resolução. Vocês podem me ajudar?");
// Everything the lead told until it was convinced, except who decides and until when.
const convincedHistory = [
  OPENING, say("user", "Quanto você quer gastar?"), say("assistant", "Posso gastar R$ 1.500."), say("user", "Para que você usa hoje?"), say("assistant", FACTS.today), say("user", "O que acontece?"), say("assistant", FACTS.obstacle),
  say("user", "Segue a proposta."), say("assistant", OBJECTION_LINE), say("user", "O que aconteceu?"), say("assistant", REASON), say("user", "Aqui você tem garantia de 90 dias."), say("assistant", LEAD_IS_CONVINCED[disc]), say("assistant", "Pode seguir com a proposta."),
];
const reporting: SaleProgress = { moment: "handoff", gate: "report", startedAt: { profile: 0, problem: 3, offer: 7, handoff: convincedHistory.length } };
const choosing: SaleProgress = { ...reporting, gate: "schedule" };
const goodCrm = buildCrmState({ contactName: "Renata", budget: "1500", authority: "a família", pain: "não roda jogos", timing: "14 dias", notes: "preço, fechou com garantia de 90 dias" });
const GOOD_REPORT = "Renata não consegue rodar jogos, e isso acontece quase toda semana. Já comprou um novo e se arrependeu. Achou caro, e fechamos com garantia de 90 dias.";
const approvedOnce: HandoffProgress = { reports: [{ text: GOOD_REPORT, approved: true, notice: null }], crm: HANDOFF_FIELDS.map((field) => ({ field, verdict: "right" })), triedSlotIds: [], slotId: null };

type State = { sale: SaleProgress; history: SimulationHistoryMessage[]; evidence: AssessmentEvidence[]; diagnosis: DiagnosisProgress; negotiation: NegotiationProgress; handoff?: HandoffProgress };
type Overrides = Partial<State> & { kind?: TurnKind; message?: string; crm?: CrmState; phase?: ArenaPhase; turnId?: string; scenario?: PedagogyScenario };
function turnOf({ turnId = "turn-1", kind = "message", message = "Tudo certo por aqui.", sale = reporting, history = convincedHistory, crm = goodCrm, phase = "simulation", ...rest }: Overrides = {}): SaleTurnInput {
  const journey = buildJourney({ currentLevel: 5, phase });
  const played = rest.scenario ?? scenario;
  const input: SimulationInput = {
    tenant: demoTenant, tenantConfig: demoTenantConfig, user: demoUsers[1], journey, levelId: 5, phase, sessionId: "n5-session", message, sourceTurnId: turnId, scenario: played, crmState: crm,
    confirmedHistory: history, previousEvidence: rest.evidence ?? [], diagnosis: rest.diagnosis ?? EMPTY_DIAGNOSIS_PROGRESS, negotiation: rest.negotiation ?? EMPTY_NEGOTIATION_PROGRESS, handoff: rest.handoff,
    turnKind: kind,
    ...(kind === "qualify" || kind === "disqualify" ? { intents: { asked: [], decision: "none" as const, reason: "none" as const, respectful: true } } : {}),
  };
  return { turnId, sessionId: "n5-session", kind, message, phase, journey, scenario: played, history, personaContext: persona, leadName: "Renata Lima", input, sale };
}
const admission = (model: string) => ({ turnId: "turn-1", attemptId: crypto.randomUUID(), model });
const options = () => ({ actor, preadmitted: admission("primary"), admitFallback: vi.fn(async (model: string) => admission(model)), admitIdeas: vi.fn(async (model: string) => admission(model)) });
const run = (overrides: Overrides = {}, given = options()) => simulateSaleTurn(turnOf(overrides), given);
const send = (message = GOOD_REPORT, overrides: Overrides = {}) => run({ kind: "diagnosis", message, ...overrides });

const streamed = (output: Record<string, unknown>) => ({ partialOutputStream: (async function* () { /* no partials */ })(), output: Promise.resolve(output), totalUsage: Promise.resolve(usage) });
const leadSays = (leadReplyText: string, rest: Record<string, unknown> = {}) => stream.mockReturnValueOnce(streamed({ question: "", leadReplyText, ...rest }));
const reads = (output: Record<string, unknown>) => generate.mockResolvedValueOnce({ output, usage });
const SUPPORTS = [{ diagnosisQuote: "acontece quase toda semana", leadQuote: "Isso acontece quase toda semana" }, { diagnosisQuote: "Já comprou um novo e se arrependeu", leadQuote: "Já comprei um novo no ano passado" }];
const judged = (over: Record<string, unknown> = {}) => reads({ conclusionQuote: "não consegue rodar jogos", conclusion: "matches", supports: SUPPORTS, invented: [], ...over });
const secondReading = (confirmed: boolean) => reads({ why: "porque sim", confirmed });
const down = () => { generate.mockRejectedValue(new Error("down")); stream.mockImplementation(() => { throw new Error("down"); }); };
const observed = (evidence: AssessmentEvidence[] | undefined) => (evidence ?? []).filter((item) => item.kind === "observed").map((item) => item.criterionId);

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("report", () => {
  it("approved, opens the meeting, and the lead says when it can", async () => {
    judged();
    const result = await send();
    expect(result.sale).toEqual(choosing);
    expect(result.handoff).toEqual({ reports: [{ text: GOOD_REPORT, approved: true, notice: null }], crm: HANDOFF_FIELDS.map((field) => ({ field, verdict: ["authority", "timing"].includes(field) ? "not-said" : "right" })), triedSlotIds: [], slotId: null });
    expect(result.evaluation).toMatchObject({ closingText: meeting.availability, modelUsed: "primary", gameOver: false, levelCompleted: false, telemetryVerbs: [], failureCodes: [] });
    expect(observed(result.evidence)).toEqual(["n5.crm-consistent", "n5.handoff-complete"]);
    expect(() => simulationEvaluationSchema.parse(result.evaluation)).not.toThrow();
  });
  it("is judged with the reserved call, by who knows the case, the offer and what was agreed", async () => {
    judged();
    const given = options();
    await simulateSaleTurn(turnOf({ kind: "diagnosis", message: GOOD_REPORT }), given);
    expect(generate).toHaveBeenCalledOnce();
    expect(given.admitFallback).not.toHaveBeenCalled();
    expect(given.admitIdeas).not.toHaveBeenCalled();
    const { system, prompt } = generate.mock.calls[0][0];
    for (const text of [scenario.leadCase!.need, REASON, "garantia de 90 dias", "R$ 1.700", FACTS.obstacle]) expect(system.replace(/\u00a0/g, " ")).toContain(text);
    expect(prompt).toContain(GOOD_REPORT);
  });
  it("a refused one leaves the notice and another try, and the CRM can be fixed before it", async () => {
    judged();
    const refused = await send(GOOD_REPORT, { crm: { ...goodCrm, budget: "1700" } });
    expect(refused.sale).toEqual(reporting);
    expect(refused.handoff!.reports).toEqual([{ text: GOOD_REPORT, approved: false, notice: expect.stringContaining("orçamento do CRM") }]);
    expect(refused.handoff!.crm).toContainEqual({ field: "budget", verdict: "wrong" });
    expect(refused.evaluation).toMatchObject({ gameOver: false, feedback: refused.handoff!.reports[0].notice });
    expect(refused.evaluation.closingText).toBeUndefined();
    // The database refuses a turn with no text.
    expect(refused.evaluation.leadReplyText).not.toBe("");
    expect(observed(refused.evidence)).toEqual([]);
    judged();
    const approved = await send(GOOD_REPORT, { handoff: refused.handoff });
    expect(approved.sale.gate).toBe("schedule");
    expect(approved.handoff!.reports).toHaveLength(2);
  });
  it.each([["simulation", { ...approvedOnce, reports: [{ text: "x", approved: false, notice: "Aviso" }] }, ["lost-simulation"]], ["boss", undefined, ["lost-boss-fight"]]] as const)("the last one refused ends the %s", async (phase, handoff, telemetryVerbs) => {
    judged();
    const result = await send("Renata não consegue rodar jogos.", { phase, handoff: handoff as HandoffProgress | undefined });
    expect(result.evaluation).toMatchObject({ gameOver: true, telemetryVerbs });
    expect(result.handoff!.reports.at(-1)).toMatchObject({ approved: false, notice: expect.stringContaining("condição") });
  });
  it("an invented fact counts only when a second reading confirms it", async () => {
    const report = `${GOOD_REPORT} Tem pressa.`;
    const accused = async (answer: () => unknown) => { judged({ invented: ["Tem pressa."] }); answer(); return send(report, { phase: "boss" }); };
    const confirmed = await accused(() => secondReading(true));
    expect(confirmed.evaluation.gameOver).toBe(true);
    expect(confirmed.handoff!.reports[0].notice).toContain("“Tem pressa”");
    expect((await accused(() => secondReading(false))).sale.gate).toBe("schedule");
    generate.mockReset();
    judged({ invented: ["Tem pressa."] });
    generate.mockRejectedValue(new Error("down"));
    expect((await send(report, { phase: "boss" })).sale.gate).toBe("schedule");
  });
  it("does not spend a second reading on what the offer or the lead already says", async () => {
    judged({ invented: ["fechamos com garantia de 90 dias", "algo que não está no relatório"] });
    expect((await send()).sale.gate).toBe("schedule");
    expect(generate).toHaveBeenCalledOnce();
  });
  it("the AI alone cannot say that the problem is missing when it is written there", async () => {
    judged({ conclusion: "absent", conclusionQuote: "" });
    expect((await send(GOOD_REPORT, { phase: "boss" })).sale.gate).toBe("schedule");
    judged({ conclusion: "absent", conclusionQuote: "" });
    const vague = await send("Isso acontece quase toda semana. Já comprou um novo e se arrependeu. Fechamos com garantia de 90 dias.");
    expect(vague.handoff!.reports[0].notice).toContain("do que Renata precisa");
  });
  it("a judge that quotes what is not in the report is not heard", async () => {
    judged({ conclusionQuote: "quer um celular" });
    judged();
    expect((await send()).evaluation.modelUsed).toBe("fallback");
  });
  it("does not wait for models that hang: past the deadline, the checks of the server decide", async () => {
    generate.mockImplementation(({ abortSignal }: { abortSignal: AbortSignal }) => new Promise((_resolve, reject) => abortSignal.addEventListener("abort", () => reject(new Error("cut")))));
    expect((await send(GOOD_REPORT)).sale.gate).toBe("schedule");
  }, 2_000);

  it("with no model, the checks of the server decide", async () => {
    down();
    const approved = await send(GOOD_REPORT, { phase: "boss" });
    expect(approved.sale.gate).toBe("schedule");
    expect(approved.evaluation).toMatchObject({ modelUsed: "deterministic-fallback", aiFallbackReason: "live-ai-provider-or-schema-error" });
    expect((await send(GOOD_REPORT.replace("90 dias", "2 anos"))).handoff!.reports[0]).toMatchObject({ approved: false, notice: expect.stringContaining("“2 anos”") });
    expect((await send(GOOD_REPORT, { crm: { ...goodCrm, timing: "30 dias" } })).handoff!.reports[0].approved).toBe(false);
  });
});

describe("conversation while the report is open", () => {
  const asked = (message: string, overrides: Overrides = {}) => run({ message, ...overrides });

  it("answers in the voice of the lead, with the whole conversation, and changes nothing else", async () => {
    leadSays("Um tempão perdido toda semana, viu.");
    const { evaluation, sale, handoff, ...rest } = await asked("Me lembra o que mais te atrapalhava?");
    expect(evaluation).toMatchObject({ leadReplyText: "Um tempão perdido toda semana, viu.", modelUsed: "primary", telemetryVerbs: [], gameOver: false });
    expect(sale).toEqual(reporting);
    expect(handoff).toBeUndefined();
    for (const progress of ["diagnosis", "negotiation"]) expect(rest).not.toHaveProperty(progress);
    const { system, prompt } = stream.mock.calls[0][0];
    for (const text of ["R$ 1.500", "14 dias", SHARED_DECIDERS.B2C[0], REASON, "garantia de 90 dias"]) expect(system.replace(/\u00a0/g, " ")).toContain(text);
    expect(prompt).toContain(FACTS.today);
    expect(generate).not.toHaveBeenCalled();
  });
  it.each([
    ["Qual é o seu orçamento?", "Prefiro não falar disso agora.", /1\.500/], ["Me confirma o prazo, por favor?", "Isso a gente vê.", /14 dias/], ["Quem mais participa da decisão?", "Isso é comigo.", /família/],
    ["Anotei 1500 de orçamento, certo?", "Isso mesmo!", /1\.500/], ["Então são 14 dias, né?", "Isso!", /14 dias/],
  ])("always tells the seller what the case says: %s", async (message, dodge, expected) => {
    leadSays(dodge);
    const { evaluation } = await asked(message);
    expect(evaluation.leadReplyText).toMatch(expected);
    expect(evaluation.leadReplyText).not.toContain(dodge);
  });
  it.each([
    ["Como você prefere pagar, no cartão?", "No cartão mesmo."], ["Você decidiu rápido, hein?", "Pois é, gostei da condição."], ["Obrigado pela decisão! Posso seguir?", "Pode sim."], ["Você tem pressa para a reunião?", "Aguardo os seus horários."],
    ["Você vai pagar pela empresa ou pessoa física?", "Pela pessoa física."], ["Posso conversar com você amanhã sobre a entrega?", "Pode sim, amanhã eu estou por aqui."],
    ["Tudo certo então?", "Tudo certo. Ainda estou usando o computador antigo, então quanto antes melhor."],
  ])("keeps a good reply to what is not about the purchase: %s", async (message, reply) => {
    leadSays(reply);
    expect((await asked(message)).evaluation).toMatchObject({ leadReplyText: reply, modelUsed: "primary" });
  });
  it("completes an answer that told only half of what was asked", async () => {
    leadSays("Tenho uns 1.500 para isso.");
    const { evaluation } = await asked("Qual o orçamento e para quando você precisa?");
    expect(evaluation.leadReplyText).toMatch(/^Tenho uns 1\.500 para isso\. .*14 dias/);
  });
  it("leaves alone an answer that already has the number, in any form", async () => {
    leadSays("Em duas semanas, no máximo.");
    expect((await asked("Para quando você precisa?")).evaluation.leadReplyText).toBe("Em duas semanas, no máximo.");
  });
  it.each([
    ["another budget", "Dá para pagar R$ 3.000."], ["a day for the meeting", "Pode ser na quinta de manhã."], ["the objection again", "Ainda acho caro, viu."],
    ["the seller's own words", "Vou passar os seus dados para o nosso especialista agora."],
  ])("refuses %s, and the next model answers", async (_what, refused) => {
    leadSays(refused);
    leadSays("Combinado, fico no aguardo.");
    expect((await asked("Vou passar os seus dados para o nosso especialista agora.")).evaluation).toMatchObject({ leadReplyText: "Combinado, fico no aguardo.", modelUsed: "fallback" });
  });

  describe("when no model answers", () => {
    beforeEach(down);
    it.each([
      ["Qual o seu orçamento?", /1\.500/], ["Para quando você precisa?", /14 dias/], ["Quem decide a compra?", /família/], ["O orçamento e o prazo, por favor: quais são?", /1\.500.*14 dias/],
      ["É para uso pessoal ou para a empresa?", /uso pessoal/], ["O que te preocupava?", /poucas semanas/], ["O que fez você fechar?", /garantia de 90 dias/], ["O que acontecia no seu computador?", /trava/],
      ["Antes de te passar, o que quase fez você desistir?", /poucas semanas/], ["Me lembra qual era o problema?", /rodar jogos/], ["Confirmando: 1500 e 14 dias?", /1\.500.*14 dias/],
      ["Até quanto dá pra investir?", /1\.500/], ["Me confirma o valor que você tem?", /1\.500/], ["Alguém precisa aprovar antes?", /família/], ["Vai precisar consultar alguém?", /família/], ["Qual o orçamento e o prazo?", /1\.500.*14 dias/],
    ])("answers from the case: %s", async (message, expected) => {
      const { evaluation, sale } = await asked(message);
      expect(evaluation.leadReplyText).toMatch(expected);
      expect(evaluation.modelUsed).toBe("deterministic-fallback");
      expect(sale).toEqual(reporting);
    });
    it.each([["Obrigado pela decisão! Posso seguir?", /família/], ["Você tem pressa para a reunião?", /14 dias/], ["Como você prefere pagar, no cartão?", /1\.500/]])("does not answer about the purchase when asked something else: %s", async (message, other) => {
      expect((await asked(message)).evaluation.leadReplyText).not.toMatch(other);
    });
    it("asks to hear again what it did not understand, and never tells a day for the meeting", async () => {
      expect((await asked("Você gosta de futebol?")).evaluation.leadReplyText).toBe(SALE_RESERVE_LINES[disc].askAgain);
      expect((await asked("Que dia você pode falar com o especialista?")).evaluation.leadReplyText).not.toMatch(/segunda|terça|quarta|quinta|sexta|manhã|tarde|14 dias/);
      expect((await asked("Obrigado, já volto.")).evaluation.leadReplyText).not.toBe(SALE_RESERVE_LINES[disc].askAgain);
    });
    it.each([[DECIDES_ALONE, /sou eu/], [SHARED_DECIDERS.B2C[1], /eu, junto com um irmão/], [SHARED_DECIDERS.B2B[1], /eu, junto com um sócio/], [SHARED_DECIDERS.B2B[0], /diretoria/]])("speaks of itself in the first person: %s", async (decider, expected) => {
      const played = { ...scenario, sale: { ...scenario.sale!, facts: { ...scenario.sale!.facts, decider } } };
      const { leadReplyText } = (await asked("Quem decide a compra?", { scenario: played })).evaluation;
      expect(leadReplyText).toMatch(expected);
      expect(leadReplyText).not.toContain("quem está comprando");
      // The CRM takes it for told.
      expect(reviewCrm({ crm: { authority: decider }, scenario: played, leadTexts: [leadReplyText] })).toContainEqual({ field: "authority", verdict: "right" });
    });
    it("has no limit of messages", async () => {
      const long = [...convincedHistory, ...Array.from({ length: 30 }, () => [say("user", "Qual o prazo?"), say("assistant", "Preciso receber em 14 dias.")]).flat()];
      expect((await asked("Qual o seu orçamento?", { history: long })).sale).toEqual(reporting);
    });
  });
  it("tells the seller that the monthly limit was reached", async () => {
    down();
    const refused = vi.fn(async () => { throw new AiUsageError("ai-limit-reached"); });
    for (const kind of ["message", "diagnosis"] as const) await expect(run({ kind, message: GOOD_REPORT }, { ...options(), admitFallback: refused, admitIdeas: refused })).rejects.toBeInstanceOf(AiUsageError);
  });
});

describe("meeting", () => {
  const choose = (label: string, overrides: Overrides = {}) => run({ kind: "schedule", message: `Renata, marquei com o nosso especialista: ${label}. Pode ser?`, sale: choosing, handoff: approvedOnce, ...overrides });

  it("a time the lead cannot make is counted, and the choice stays open", async () => {
    const once = await choose(wrong.label);
    expect(once.evaluation).toMatchObject({ leadReplyText: MEETING_REPLIES[disc].busy, gameOver: false, telemetryVerbs: [] });
    expect(once.evaluation.aiFallbackReason).toBeUndefined();
    expect(once.sale).toEqual(choosing);
    expect(once.handoff).toEqual({ ...approvedOnce, triedSlotIds: [wrong.id] });
    expect(observed(once.evidence)).toEqual([]);
  });
  it.each([["simulation", ["won-simulation"]], ["boss", ["won-boss-fight", "completed-level"]]] as const)("the right time wins the %s, with no AI call", async (phase, telemetryVerbs) => {
    const tried = { ...approvedOnce, triedSlotIds: [wrong.id] };
    const { evaluation, handoff, evidence } = await choose(right.label, { phase, handoff: tried });
    expect(evaluation).toMatchObject({ leadReplyText: MEETING_REPLIES[disc].fits, telemetryVerbs, gameOver: false });
    expect(handoff).toEqual({ ...tried, slotId: right.id });
    expect(observed(evidence)).toEqual(["n5.meeting-agreed"]);
    expect(generate).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });
  it("a time that is not in the list books nothing", async () => {
    await expect(choose("domingo, 07/03, às 10h")).rejects.toThrow();
  });
});

describe("a whole match", () => {
  type Move = { message: string; kind?: TurnKind; crm?: CrmState; ai?: () => void };
  const start: State = { sale: EMPTY_SALE, history: [OPENING], evidence: [], diagnosis: EMPTY_DIAGNOSIS_PROGRESS, negotiation: EMPTY_NEGOTIATION_PROGRESS };
  async function play(moves: Move[], phase: ArenaPhase, played = scenario, opening = OPENING.content) {
    let state = { ...start, history: [say("assistant", opening)] };
    let last: SimulationEvaluation | null = null;
    const gates: string[] = [];
    for (const [index, { message, kind, crm, ai }] of moves.entries()) {
      ai?.();
      const { evaluation, ...written } = await run({ ...state, turnId: `turn-${index}`, message, kind, crm, phase, scenario: played });
      expect(() => simulationEvaluationSchema.parse(evaluation)).not.toThrow();
      // The report is not a message of the chat; the closing line of any turn is.
      const lines = kind === "diagnosis" ? [] : [say("user", message), say("assistant", evaluation.leadReplyText)];
      state = { ...state, ...written, history: [...state.history, ...lines, ...(evaluation.closingText ? [say("assistant", evaluation.closingText)] : [])] };
      gates.push(`${state.sale.moment}:${state.sale.gate}`);
      last = evaluation;
      if (evaluation.gameOver || evaluation.levelCompleted || evaluation.telemetryVerbs.length) break;
    }
    return { state, evaluation: last!, gates };
  }
  const PURCHASE = { quote: "", topic: "other", tone: "stated", use: "not-said" };
  const profile = (asked: string[], reply: string, disclosures: unknown[] = []) => () => {
    reads({ asked, decision: "none", reason: "none", respectful: true });
    stream.mockReturnValueOnce(streamed({ leadReplyText: reply, disclosures, purchase: PURCHASE }));
  };
  const problem = (stage: SaleStage) => () => leadSays(FACTS[stage], { toldClues: [{ clueId: `${stage}-1`, quote: FACTS[stage] }] });
  const offer = (reading: Partial<NegotiationReading>, reply: string, toldClues: unknown[] = []) => () => {
    reads({ acknowledged: "", asked: "none", askedQuote: "", offered: [], discount: "", confrontation: "", promised: "", tone: "respectful", price: "none", ...reading });
    leadSays(reply, { toldClues });
  };
  const WELCOME = "Entendo, é um valor para pensar com calma.";
  const moves = (withAi: boolean): Move[] => ([
    { message: "Oi! Aqui é o David. Posso fazer algumas perguntas?", ai: profile([], "Claro, pode perguntar.") },
    { message: "É para uso pessoal ou para a sua empresa?", ai: profile(["segment"], "É para uso pessoal.", [{ factId: "customer-segment", state: "confirmed", quote: "É para uso pessoal" }]) },
    { message: "E quanto você pensou em gastar?", ai: profile(["redFlag:0"], "Posso gastar R$ 1.500.", [{ factId: "red-flag:0", state: "denied", quote: "Posso gastar R$ 1.500" }]) },
    { message: "Conseguimos te atender!", kind: "qualify" },
    { message: "Para que você usa o que tem hoje?", ai: problem("today") }, { message: "E o que mais te atrapalha?", ai: problem("obstacle") },
    { message: "Segue a proposta.", kind: "offer" },
    { message: `${WELCOME} O que te preocupa?`, ai: offer({ acknowledged: WELCOME, asked: "open", askedQuote: "O que te preocupa?" }, "Já passei raiva com isso antes.", [{ clueId: "sign", quote: "Já passei raiva com isso antes." }]) },
    { message: "O que aconteceu da última vez?", ai: offer({ asked: "on-target", askedQuote: "O que aconteceu da última vez?" }, REASON, [{ clueId: "reason", quote: REASON }]) },
    { message: "Aqui você tem garantia de 90 dias.", ai: offer({ offered: [{ conditionId: "c1", quote: "garantia de 90 dias" }] }, "Isso resolve.") },
    { message: "Quem decide a compra com você?", ai: () => leadSays("Minha família decide junto comigo.") },
    { message: "E para quando você precisa?", ai: () => leadSays("Preciso em 14 dias.") },
    { message: GOOD_REPORT, kind: "diagnosis", crm: { ...goodCrm, notes: "preço" }, ai: () => judged() },
    { message: GOOD_REPORT, kind: "diagnosis", crm: goodCrm, ai: () => judged() },
    { message: `Marquei: ${wrong.label}. Pode ser?`, kind: "schedule" },
    { message: `Marquei: ${right.label}. Pode ser?`, kind: "schedule" },
  ] satisfies Move[]).map(({ ai, ...move }: Move) => (withAi ? { ...move, ai } : move));
  const GATES = [
    "profile:null", "profile:null", "profile:decide", "problem:null", "problem:null", "problem:send-offer", "offer:null", "offer:null", "offer:null",
    "handoff:report", "handoff:report", "handoff:report", "handoff:report", "handoff:schedule", "handoff:schedule", "handoff:schedule",
  ];

  it.each([["fake models", true], ["every model failing", false]] as const)("goes from the profile to the meeting with %s", async (_name, withAi) => {
    if (!withAi) down();
    const { state, evaluation, gates } = await play(moves(withAi), "simulation");
    expect(gates).toEqual(GATES);
    expect(evaluation.telemetryVerbs).toEqual(["won-simulation"]);
    expect(evaluation.modelUsed).toBe("deterministic-fallback");
    expect(observed(state.evidence).filter((id) => id.startsWith("n5."))).toEqual(["n5.fit-decision", "n5.need-checked", "n5.cause-isolated", "n5.response-aligned", "n5.crm-consistent", "n5.handoff-complete", "n5.meeting-agreed"]);
    expect(state.handoff).toMatchObject({ reports: [{ approved: false }, { approved: true }], triedSlotIds: [wrong.id], slotId: right.id });
    // The lead said everything, so no field is left as something it did not tell.
    expect(state.handoff!.crm.map(({ verdict }) => verdict)).toEqual(HANDOFF_FIELDS.map(() => "right"));
    expect(state.sale.startedAt.handoff).toBe(state.history.findIndex(({ content }) => content === "Quem decide a compra com você?"));
  });
  it("in the challenge, the first refused report ends it", async () => {
    down();
    const { state, evaluation } = await play(moves(false), "boss");
    expect(evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-boss-fight"] });
    expect(state.handoff!.reports).toHaveLength(1);
  });
  it("with every model failing, a good seller wins every challenge a real company draws", async () => {
    down();
    const tenantConfig = {
      ...demoTenantConfig, market: "Computadores", averageTicket: 1500, commonObjections: ["Preço", "Prazo de entrega", "Preciso falar com o sócio", "Não conheço a empresa"], productPainPoints: ["Não consegue trabalhar em alta performance", "Não consegue rodar jogos em alta resolução"],
      offerConditions: ["garantia de 90 dias", "parcelamento em até 10x sem juros", "entrega em até 48 horas"],
      icpCriteria: { segments: ["B2B" as const, "B2C" as const], size: null, redFlags: ["Revenda ou distribuidor", "Orçamento abaixo de R$ 800 por máquina"] },
    };
    for (let at = 0; at < 40; at += 1) {
      const seed = `passagem-${at}`;
      const journey = { ...buildJourney({ currentLevel: 5, phase: "boss" }), id: `jornada-${at}`, consecutiveSimulationWins: at % 7 };
      const skeleton = buildSaleSkeleton({ seed, levelId: 5, phase: "boss", journey, tenantConfig });
      const voice = reserveSaleVoice(skeleton, disc, tenantConfig.market);
      const { sale, ...rest } = withVoice(skeleton, voice);
      const times = meetingSlots(seed, "2027-03-01T15:00:00Z", disc);
      const { facts, pain, leadCase, negotiation: { objection, hints, conditions, answerId } } = skeleton;
      const agreed = conditions.find(({ id }) => id === answerId)!.text;
      const crm = buildCrmState({ contactName: "Renata", budget: String(facts.budget), authority: facts.decider, pain, timing: `${facts.deadlineDays} dias`, notes: `${objection}, fechou com ${agreed}` });
      const { evaluation, state } = await play([
        { message: "Oi! Posso fazer algumas perguntas?" }, { message: "É para uso pessoal ou para a sua empresa?" }, ...tenantConfig.icpCriteria.redFlags.map((flag) => ({ message: redFlagQuestion(flag) })),
        { message: "Conseguimos te atender!", kind: "qualify" }, ...leadCase.clues.map(({ question }) => ({ message: question })), { message: "Segue a proposta.", kind: "offer" },
        { message: hints.acknowledge.split("\n")[0] }, { message: hints.reason.split("\n")[0] }, { message: `Aqui você tem ${agreed}.` },
        { message: "Me confirma o orçamento e o prazo?" }, { message: "E quem decide?" },
        { message: `O problema: ${pain}. O que contou: ${leadCase.clues.slice(0, 2).map(({ fact }) => fact).join(" ")} Combinamos ${agreed}.`, kind: "diagnosis", crm },
        { message: `Marquei: ${times.slots.find(({ fits }) => fits)!.label}. Pode ser?`, kind: "schedule" },
      ], "boss", { ...scenario, ...rest, sale: { ...sale!, meeting: times } }, voice.opening);
      const label = [...state.history.map(({ content }) => content), JSON.stringify(state.handoff)].join("\n");
      expect(evaluation.levelCompleted, label).toBe(true);
      expect(state.handoff!.crm.map(({ verdict }) => verdict), label).toEqual(HANDOFF_FIELDS.map(() => "right"));
    }
  });
  it("asks no AI for ideas about the problem", async () => {
    const [first] = moves(true).filter(({ message }) => message === "Para que você usa o que tem hoje?");
    first.ai!();
    const { evaluation } = await run({ message: first.message, sale: { moment: "problem", gate: null, startedAt: { profile: 0, problem: 1 } }, history: [OPENING] });
    expect(evaluation.leadReplyText).toBe(FACTS.today);
    expect(generate).not.toHaveBeenCalled();
  });
});
