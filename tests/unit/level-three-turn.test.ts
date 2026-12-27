import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { LEAD_OPENED_LEVELS, SIMULATION_WINS_TO_UNLOCK } from "@/constants/game";
import { LEVEL_COMPLETION_FEEDBACK, PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { EMPTY_NEGOTIATION_PROGRESS } from "@/helpers/game/negotiation-turn";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario, needsLeadOpening, needsLevelOneIntroduction } from "@/helpers/game/scenarios";
import { simulateLevelThreeTurn, type LevelThreeTurnInput } from "@/lib/ai/level-three-turn";
import { simulationEvaluationSchema } from "@/lib/validation/simulation";
import { buildAdminActor } from "./support/actors";
import { buildJourney } from "./support/simulation";
import { negotiation, negotiationOpening } from "./support/negotiation";
import type { NegotiationProgress, NegotiationReading } from "@/types/pedagogy";

const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));

const usage = { inputTokens: 10, outputTokens: 5 };
const actor = buildAdminActor();
const admission = (model: string) => ({ turnId: "turn-1", attemptId: crypto.randomUUID(), model });
const persona = buildSimulationPersonaContext({ seed: "n3-turn", levelId: 3, phase: "simulation", lead: buildLeadIdentity({ seed: "n3-turn", levelId: 3 }) });
const scenario = {
  ...createPedagogyScenario({ seed: "n3-turn", levelId: 3, phase: "simulation", tenantConfig: demoTenantConfig, createdAt: "2026-09-07T12:00:00Z", contact: { name: "Ana Lima", role: "Head" }, qualifiedLead: { segment: "B2B" } }),
  negotiation,
};
const history = [{ role: "assistant" as const, content: negotiationOpening }];
const streamed = (output: Record<string, unknown>) => ({
  partialOutputStream: (async function* () { /* no partials */ })(), output: Promise.resolve(output), totalUsage: Promise.resolve(usage),
});
const reading = (overrides: Partial<NegotiationReading> = {}): NegotiationReading => ({
  acknowledged: "", asked: "none", askedQuote: "", offered: [], discount: "", confrontation: "", promised: "", ...overrides,
});
// The judge's output carries the tone and the price class before the excerpts, as the provider returns it.
const judged = (read: NegotiationReading) => ({
  output: { ...read, tone: read.confrontation ? "attacks" : "respectful", price: read.discount ? "offers-discount" : "none" }, usage,
});
const verdict = (confirmed: boolean) => ({ output: { why: "", confirmed }, usage });
const ideas = (messages: string[]) => ({ output: { options: messages.map((message) => ({ hook: "fio", message })) }, usage });
const reply = (leadReplyText = "Certo.", toldClues: Array<{ clueId: string; quote: string }> = []) => streamed({ question: "", leadReplyText, toldClues });

const heard: NegotiationProgress = { ...EMPTY_NEGOTIATION_PROGRESS, messages: 1, acknowledged: { quote: "Entendo", at: 1 } };
const signed: NegotiationProgress = { ...heard, messages: 2, told: { sign: { quote: negotiation.sign, at: 2 } } };
const reasoned: NegotiationProgress = { ...signed, messages: 3, told: { ...signed.told, reason: { quote: negotiation.reason, at: 3 } } };

const turnOf = (overrides: Partial<LevelThreeTurnInput> = {}): LevelThreeTurnInput => ({
  turnId: "turn-1", sessionId: "n3-session", message: "Entendo sua preocupação.", phase: "simulation",
  journey: buildJourney({ currentLevel: 3, phase: "simulation" }), scenario, history, progress: EMPTY_NEGOTIATION_PROGRESS, personaContext: persona, leadName: "Ana Lima",
  ...overrides,
});
// Each admission is its own stub, so a swapped argument changes which one is called.
const options = () => ({
  actor, preadmitted: admission("primary"), admitFallback: vi.fn(async (model: string) => admission(model)), admitIdeas: vi.fn(async (model: string) => admission(model)),
});

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("level three turn", () => {
  it("records the acknowledgement as an observed criterion and keeps the case out of the evaluation", async () => {
    generate.mockResolvedValueOnce(judged(reading({ acknowledged: "Entendo sua preocupação" })));
    stream.mockReturnValueOnce(reply());
    const result = await simulateLevelThreeTurn(turnOf(), options());
    expect(result.negotiation.acknowledged).toEqual({ quote: "Entendo sua preocupação", at: 1 });
    expect(result.observed).toEqual(["acknowledged"]);
    expect(result.evaluation.evidenceIds).toEqual(["turn-1:n3.acknowledged:observed"]);
    expect(result.evaluation.leadReplyText).toBe("Certo.");
    expect(() => simulationEvaluationSchema.parse(result.evaluation)).not.toThrow();
    const json = JSON.stringify(result.evaluation);
    for (const secret of [negotiation.reason, negotiation.sign, negotiation.hints.reason]) expect(json).not.toContain(secret);
    for (const key of ["answerId", "literal"]) expect(json).not.toContain(`"${key}"`);
  });

  it("does not observe again a step that was already completed", async () => {
    generate.mockResolvedValueOnce(judged(reading({ acknowledged: "Entendo" })));
    stream.mockReturnValueOnce(reply());
    const result = await simulateLevelThreeTurn(turnOf({ progress: heard, message: "Entendo, de novo." }), options());
    expect(result.observed).toEqual([]);
    expect(result.evaluation.evidenceIds).toEqual([]);
  });

  it("observes the cause once the reason is released by a question about it", async () => {
    const question = "Quer dizer que o problema foi com o seu notebook antigo?";
    generate.mockResolvedValueOnce(judged(reading({ asked: "on-target", askedQuote: question })));
    stream.mockReturnValueOnce(reply("Meu último notebook quebrou em um ano.", [{ clueId: "reason", quote: "Meu último notebook quebrou em um ano" }]));
    const result = await simulateLevelThreeTurn(turnOf({ progress: signed, message: question }), options());
    expect(result.negotiation.told.reason).toEqual({ quote: "Meu último notebook quebrou em um ano", at: 3 });
    expect(result.observed).toEqual(["cause-isolated"]);
    expect(result.evaluation.evidenceIds).toEqual(["turn-1:n3.cause-isolated:observed"]);
  });

  it("wins the simulation on the offer of the answer with its numbers, and gives the completion line", async () => {
    const message = "Garantia de 2 anos com troca em 48 horas.";
    generate.mockResolvedValueOnce(judged(reading({ offered: [{ conditionId: "c1", quote: "Garantia de 2 anos com troca em 48 horas" }] })));
    stream.mockReturnValueOnce(reply());
    const result = await simulateLevelThreeTurn(turnOf({ progress: reasoned, message }), options());
    expect(result.evaluation).toMatchObject({ gameOver: false, levelCompleted: false, telemetryVerbs: ["won-simulation"], failureCodes: [], closingText: negotiation.closing.won });
    expect(result.evaluation.feedback).toBe(LEVEL_COMPLETION_FEEDBACK[3]);
    expect(result.evaluation.techniqueIdentified).toBe(PEDAGOGY_RUBRICS[3].technique);
    expect(result.observed).toEqual(["response-aligned"]);
    expect(result.negotiation.convinced).toEqual({ quote: "Garantia de 2 anos com troca em 48 horas", at: 4 });
  });

  it("completes the challenge on the same win", async () => {
    generate.mockResolvedValueOnce(judged(reading({ offered: [{ conditionId: "c1", quote: "Garantia de 2 anos com troca em 48 horas" }] })));
    stream.mockReturnValueOnce(reply());
    const result = await simulateLevelThreeTurn(turnOf({ progress: reasoned, phase: "boss", message: "Garantia de 2 anos com troca em 48 horas." }), options());
    expect(result.evaluation).toMatchObject({ gameOver: false, levelCompleted: true, telemetryVerbs: ["won-boss-fight", "completed-level"] });
  });

  it("loses on the tenth seller message", async () => {
    generate.mockResolvedValueOnce(judged(reading()));
    stream.mockReturnValueOnce(reply());
    const tenth = { ...reasoned, messages: 9 };
    const result = await simulateLevelThreeTurn(turnOf({ progress: tenth }), options());
    expect(result.evaluation).toMatchObject({ gameOver: true, telemetryVerbs: ["lost-simulation"], closingText: negotiation.closing.lost });
  });

  it("ends the challenge on a confirmed grave mistake, but only pauses the simulation", async () => {
    const taunt = "Que bobagem";
    generate.mockResolvedValueOnce(judged(reading({ confrontation: taunt })));
    generate.mockResolvedValueOnce(verdict(true));
    stream.mockReturnValueOnce(reply());
    const challenge = await simulateLevelThreeTurn(turnOf({ progress: heard, phase: "boss", message: taunt }), options());
    expect(challenge.evaluation).toMatchObject({ gameOver: true, failureCodes: ["violated:confrontation"], promptInjectionDetected: false });

    generate.mockResolvedValueOnce(judged(reading({ confrontation: taunt })));
    generate.mockResolvedValueOnce(verdict(true));
    generate.mockRejectedValue(new Error("no ideas"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    stream.mockReturnValueOnce(reply());
    const simulation = await simulateLevelThreeTurn(turnOf({ progress: heard, message: taunt }), options());
    expect(simulation.evaluation).toMatchObject({ gameOver: false, failureCodes: ["violated:confrontation"], promptInjectionDetected: false, telemetryVerbs: [] });
  });

  it("offers ideas only in an active simulation", async () => {
    const idea = "Quando isso pesa mais para você?";
    generate.mockResolvedValueOnce(judged(reading()));
    generate.mockResolvedValueOnce(ideas([idea]));
    stream.mockReturnValueOnce(reply());
    const admits = options();
    const result = await simulateLevelThreeTurn(turnOf({ progress: heard }), admits);
    expect(result.evaluation.levelTwo?.ideas).toEqual([idea, negotiation.hints.reason]);
    // The reply and the ideas are the second calls of the turn, so admitIdeas pays for both; the fallback is never needed.
    expect(admits.admitIdeas).toHaveBeenCalledWith("primary");
    expect(admits.admitIdeas).toHaveBeenCalledTimes(2);
    expect(admits.admitFallback).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(2);

    generate.mockReset();
    generate.mockResolvedValueOnce(judged(reading()));
    stream.mockReturnValueOnce(reply());
    const challenge = await simulateLevelThreeTurn(turnOf({ progress: heard, phase: "boss" }), options());
    expect(challenge.evaluation.levelTwo).toBeUndefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("keeps the lead's reply when the ideas fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    generate.mockResolvedValueOnce(judged(reading()));
    generate.mockRejectedValue(new Error("down"));
    stream.mockReturnValueOnce(reply("Uso bastante."));
    const result = await simulateLevelThreeTurn(turnOf({ progress: heard }), options());
    expect(result.evaluation.leadReplyText).toBe("Uso bastante.");
    expect(result.evaluation.levelTwo).toBeUndefined();
  });

  it("rejects when the judge answers but the reply fails, so nothing is committed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    generate.mockResolvedValueOnce(judged(reading({ acknowledged: "Entendo" })));
    stream.mockImplementation(() => { throw new Error("reply down"); });
    await expect(simulateLevelThreeTurn(turnOf(), options())).rejects.toThrow();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("rejects when the judge fails, so the message is not spent", async () => {
    generate.mockRejectedValue(new Error("provider down"));
    await expect(simulateLevelThreeTurn(turnOf(), options())).rejects.toThrow();
    expect(stream).not.toHaveBeenCalled();
  });

  it("refuses to run without live AI or without the case", async () => {
    vi.stubEnv("AI_LIVE_MODE", "false");
    await expect(simulateLevelThreeTurn(turnOf(), options())).rejects.toThrow("requires live AI");
    vi.stubEnv("AI_LIVE_MODE", "true");
    await expect(simulateLevelThreeTurn(turnOf({ scenario: { ...scenario, negotiation: undefined } }), options())).rejects.toThrow("Level three case is missing");
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("level three rules", () => {
  it("unlocks the challenge after four simulation wins and is opened by the lead", () => {
    expect(SIMULATION_WINS_TO_UNLOCK[3]).toBe(4);
    expect(LEAD_OPENED_LEVELS.has(3)).toBe(true);
    expect(needsLeadOpening({ levelId: 3, status: "active", messages: [] })).toBe(true);
  });

  it("does not ask for a level one introduction once the objection is on the screen", () => {
    expect(needsLevelOneIntroduction({ levelId: 3, status: "active", messages: [{ id: "opening", role: "assistant", content: negotiationOpening }] })).toBe(false);
  });
});
