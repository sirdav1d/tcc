import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { LEVEL_COMPLETION_FEEDBACK } from "@/constants/pedagogy";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { simulateLevelTwoTurn, type LevelTwoTurnInput } from "@/lib/ai/level-two-turn";
import { simulationEvaluationSchema } from "@/lib/validation/simulation";
import { buildAdminActor } from "./support/actors";
import { buildJourney } from "./support/simulation";
import { caseOpening, leadCase } from "./support/lead-case";
import type { DiagnosisProgress } from "@/types/pedagogy";
import type { SimulationHistoryMessage } from "@/types/domain";

const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));

const usage = { inputTokens: 10, outputTokens: 5 };
const actor = buildAdminActor();
const admission = (model: string) => ({ turnId: "turn-1", attemptId: crypto.randomUUID(), model });
const persona = buildSimulationPersonaContext({ seed: "n2-lead", levelId: 2, phase: "simulation", lead: buildLeadIdentity({ seed: "n2-lead", levelId: 2 }) });
const scenario = { ...createPedagogyScenario({ seed: "n2-lead", levelId: 2, phase: "simulation", tenantConfig: demoTenantConfig, createdAt: "2026-09-07T12:00:00Z", contact: { name: "Bianca Cardoso", role: "Head" } }), leadCase };
const streamed = (output: Record<string, unknown>) => ({
  partialOutputStream: (async function* () { /* no partials */ })(), output: Promise.resolve(output), totalUsage: Promise.resolve(usage),
});
const diagnosis = "Ela precisa de um computador com placa de vídeo dedicada, porque engasga nos lançamentos e já formatou sem resolver.";
const history: SimulationHistoryMessage[] = [
  { role: "assistant", content: caseOpening }, { role: "user", content: "Apresento-me" },
  { role: "assistant", content: "Engasga só nos lançamentos." }, { role: "user", content: "Quando começou?" },
  { role: "assistant", content: "Já formatei e não mudou nada." },
];
const judgement = {
  conclusion: "matches", conclusionQuote: "Ela precisa de um computador com placa de vídeo dedicada",
  supports: [
    { diagnosisQuote: "porque engasga nos lançamentos", leadQuote: "Engasga só nos lançamentos." },
    { diagnosisQuote: "já formatou sem resolver", leadQuote: "Já formatei e não mudou nada." },
  ],
  invented: [], comment: "Você percebeu o problema.",
};
const turnOf = (overrides: Partial<LevelTwoTurnInput> = {}): LevelTwoTurnInput => ({
  turnId: "turn-1", sessionId: "n2-session", kind: "message", message: "Quando começou?", phase: "simulation",
  journey: buildJourney({ currentLevel: 2, phase: "simulation" }), scenario, history, progress: EMPTY_DIAGNOSIS_PROGRESS, personaContext: persona, leadName: "Bianca Cardoso",
  ...overrides,
});
const options = () => ({ actor, preadmitted: admission("primary"), admitFallback: async (model: string) => admission(model), admitIdeas: async (model: string) => admission(model) });

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("level two conversation", () => {
  it("counts the seller message as a question and keeps the clues the lead gave", async () => {
    stream.mockReturnValueOnce(streamed({ question: "", leadReplyText: "Engasga nos lançamentos novos.", toldClues: [{ clueId: "obstacle-1", quote: "Engasga nos lançamentos" }] }));
    const result = await simulateLevelTwoTurn(turnOf({ progress: { ...EMPTY_DIAGNOSIS_PROGRESS, questions: 1 } }), options());
    expect(result.diagnosis).toMatchObject({ questions: 2, moment: "conversation" });
    expect(result.diagnosis.toldClues.map((clue) => clue.clueId)).toEqual(["obstacle-1"]);
    expect(result.evaluation.leadReplyText).toBe("Engasga nos lançamentos novos.");
    expect(result.evaluation.closingText).toBeUndefined();
    expect(() => simulationEvaluationSchema.parse(result.evaluation)).not.toThrow();
  });

  const idea = { hook: "em quais jogos", message: "E isso acontece em qualquer jogo?" };
  it("offers ideas after an answer of the simulation, and none in the challenge or once the diagnosis is open", async () => {
    const said = { question: "", leadReplyText: "Quero jogar com os amigos.", toldClues: [{ clueId: "goal-1", quote: "Quero jogar" }] };
    generate.mockResolvedValue({ output: { options: [idea] }, usage });
    const play = async (overrides: Partial<LevelTwoTurnInput>) => { stream.mockReturnValueOnce(streamed(said)); return (await simulateLevelTwoTurn(turnOf(overrides), options())).evaluation; };
    expect(simulationEvaluationSchema.parse(await play({})).levelTwo?.ideas).toEqual([idea.message]);
    expect(generate.mock.calls[0][0].prompt).toContain(said.leadReplyText);
    const { system } = generate.mock.calls[0][0];
    for (const id of ["today-1", "obstacle-1"]) expect(system).toContain(leadCase.clues.find((clue) => clue.id === id)?.topic);
    expect(system).not.toContain(leadCase.clues.find((clue) => clue.id === "goal-1")?.topic);
    expect(generate).toHaveBeenCalledTimes(1);
    const toldClues = ["today-1", "today-2", "obstacle-1"].map((clueId) => ({ clueId, quote: "x" }));
    expect((await play({ progress: { ...EMPTY_DIAGNOSIS_PROGRESS, toldClues } })).levelTwo).toBeUndefined();
    expect((await play({ phase: "boss" })).levelTwo).toBeUndefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("keeps the lead's reply when the ideas fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    stream.mockReturnValueOnce(streamed({ question: "", leadReplyText: "Uso bastante.", toldClues: [] }));
    generate.mockRejectedValue(new Error("down"));
    const { evaluation } = await simulateLevelTwoTurn(turnOf(), options());
    expect(evaluation.leadReplyText).toBe("Uso bastante.");
    expect(evaluation.levelTwo).toBeUndefined();
  });

  it("does not count the presentation and opens the diagnosis with the closing line once the stages are complete", async () => {
    const progress: DiagnosisProgress = { ...EMPTY_DIAGNOSIS_PROGRESS, questions: 4,
      toldClues: [{ clueId: "today-1", quote: "x" }, { clueId: "today-2", quote: "x" }, { clueId: "obstacle-1", quote: "x" }] };
    stream.mockReturnValueOnce(streamed({ question: "", leadReplyText: "Quero jogar com os amigos.", toldClues: [{ clueId: "goal-1", quote: "Quero jogar" }] }));
    const result = await simulateLevelTwoTurn(turnOf({ progress }), options());
    expect(result.diagnosis).toMatchObject({ questions: 5, moment: "ready" });
    expect(result.evaluation.closingText).toBe(leadCase.closing.ready);
    expect(simulationEvaluationSchema.parse(result.evaluation).closingText).toBe(leadCase.closing.ready);
    expect(result.completedStages).toEqual(["today", "obstacle", "goal"]);
  });

  it("does not count the presentation as a question", async () => {
    stream.mockReturnValueOnce(streamed({ question: "", leadReplyText: "Oi, tudo bem?", toldClues: [] }));
    const result = await simulateLevelTwoTurn(turnOf({ message: "Olá, sou o vendedor.", history: [{ role: "assistant", content: caseOpening }] }), options());
    expect(result.diagnosis.questions).toBe(0);
  });

  it("refuses to run without live AI", async () => {
    vi.stubEnv("AI_LIVE_MODE", "false");
    await expect(simulateLevelTwoTurn(turnOf(), options())).rejects.toThrow("requires live AI");
    expect(stream).not.toHaveBeenCalled();
  });
});

describe("level two diagnosis", () => {
  const withLeadReplies: DiagnosisProgress = { ...EMPTY_DIAGNOSIS_PROGRESS, questions: 6, toldClues: [
    { clueId: "obstacle-1", quote: "Engasga só nos lançamentos." }, { clueId: "obstacle-2", quote: "Já formatei e não mudou nada." }] };

  it("wins the simulation on a right and supported diagnosis, with no notice", async () => {
    generate.mockResolvedValueOnce({ output: judgement, usage });
    const result = await simulateLevelTwoTurn(turnOf({ kind: "diagnosis", message: diagnosis, history, progress: withLeadReplies }), options());
    expect(result.evaluation).toMatchObject({ gameOver: false, levelCompleted: false, telemetryVerbs: ["won-simulation"], feedback: LEVEL_COMPLETION_FEEDBACK[2] });
    expect(result.evaluation.leadReplyText).toBe(judgement.comment);
    expect(result.diagnosis.submissions).toHaveLength(1);
    expect(result.diagnosis.notice).toBeNull();
  });

  it("keeps the second chance with a notice after a rejected first submission", async () => {
    generate.mockResolvedValueOnce({ output: { ...judgement, conclusion: "differs", conclusionQuote: "Ela precisa de um notebook novo" }, usage });
    const result = await simulateLevelTwoTurn(turnOf({ kind: "diagnosis", message: "Ela precisa de um notebook novo.", history, progress: withLeadReplies }), options());
    expect(result.evaluation).toMatchObject({ gameOver: false, telemetryVerbs: [] });
    expect(result.diagnosis.notice).toMatch(/^Ainda não é disso que Bianca precisa/);
    expect(result.evaluation.feedback).toBe(result.diagnosis.notice);
  });

  it("loses the simulation on the second rejected submission", async () => {
    generate.mockResolvedValueOnce({ output: { ...judgement, conclusion: "differs", conclusionQuote: "Ela precisa de um notebook novo" }, usage });
    const once = await simulateLevelTwoTurn(turnOf({ kind: "diagnosis", message: "Ela precisa de um notebook novo.", history, progress: withLeadReplies }), options());
    generate.mockResolvedValueOnce({ output: { ...judgement, conclusion: "differs", conclusionQuote: "Ela precisa de um notebook novo" }, usage });
    const twice = await simulateLevelTwoTurn(turnOf({ kind: "diagnosis", message: "Ela precisa de um notebook novo.", history, progress: once.diagnosis }), options());
    expect(twice.evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-simulation"] });
    expect(twice.evaluation.terminationReason).toBeUndefined();
    expect(twice.diagnosis.notice).toContain("Bianca");
    expect(twice.diagnosis.notice).not.toBe(once.diagnosis.notice);
  });

  it("does not spend the submission when the AI fails", async () => {
    generate.mockRejectedValue(new Error("provider down"));
    await expect(simulateLevelTwoTurn(turnOf({ kind: "diagnosis", message: diagnosis, history, progress: withLeadReplies }), options())).rejects.toThrow();
    expect(withLeadReplies.submissions).toHaveLength(0);
  });
});
