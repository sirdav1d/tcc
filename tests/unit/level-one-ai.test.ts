import "./support/ai-quota-mocks";
import { NoObjectGeneratedError } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { buildLevelOneIntentPrompt, buildLevelOneReplyPrompt } from "@/helpers/ai/level-one-prompts";
import { revealedIcpFacts } from "@/helpers/game/icp-evidence";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { buildAdminActor } from "./support/actors";
import type { IcpCriteria, SimulationInput } from "@/types/domain";
import type { IcpScenarioFacts, LevelOneIntents, PedagogyScenario } from "@/types/pedagogy";

const { generate, stream, models } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate, streamText: stream }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getAiMaxOutputTokens: () => 900, hasLiveAiCredentials: () => true }));

const HIDDEN_SIZE = 7391;
const criteria: IcpCriteria = { segments: ["B2B"], size: { label: "pessoas em vendas", minimum: 10 }, redFlags: ["Sem orçamento"] };
const intents: LevelOneIntents = { asked: ["segment"], decision: "none", reason: "none", respectful: true };
const usage = { inputTokens: 10, outputTokens: 5 };
const actor = buildAdminActor();

function buildScenario() {
  const base = createPedagogyScenario({ seed: "n1", levelId: 1, phase: "simulation", tenantConfig: { ...demoTenantConfig, icpCriteria: criteria },
    createdAt: "2026-09-07T12:00:00Z", contact: { name: "Ana", role: "Head" } });
  return { ...base, icp: { ...base.icp!, size: HIDDEN_SIZE, failing: "redFlag:0" } } as PedagogyScenario & { icp: IcpScenarioFacts };
}

function buildInput(overrides: Partial<SimulationInput> = {}): SimulationInput {
  const user = demoUsers[1];
  return { tenant: demoTenant, tenantConfig: demoTenantConfig, user, journey: { ...createInitialJourney(user.id), currentLevel: 1, phase: "simulation" },
    levelId: 1, phase: "simulation", sessionId: "session-n1", message: "Qual o segmento?", scenario: buildScenario(), ...overrides };
}

const personaContext = buildSimulationPersonaContext({ seed: "n1", levelId: 1, phase: "simulation", lead: buildLeadIdentity({ seed: "n1", levelId: 1 }) });
const admission = (model: string) => ({ turnId: "turn", attemptId: crypto.randomUUID(), model });

function streamed(partials: string[], final = partials.at(-1)) {
  return {
    partialOutputStream: (async function* () { for (const leadReplyText of partials) yield { leadReplyText }; })(),
    output: final ? Promise.resolve({ leadReplyText: final }) : Promise.reject(new Error("invalid")),
    totalUsage: Promise.resolve(usage),
  };
}

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); vi.restoreAllMocks(); generate.mockReset(); stream.mockReset(); });

describe("level one intent classification", () => {
  it("returns parsed intents and admits only the fallback model after a failure", async () => {
    generate.mockRejectedValueOnce(new NoObjectGeneratedError({ message: "invalid", text: "", response: {} as never, usage: { ...usage, totalTokens: 15 } as never, finishReason: "stop" })).mockResolvedValueOnce({ output: intents, usage });
    const admitFallback = vi.fn(async (model: string) => admission(model));
    const preadmitted = admission("primary");
    const { classifyLevelOneIntents } = await import("@/lib/ai/level-one");
    const result = await classifyLevelOneIntents(buildInput(), { actor, preadmitted, admitFallback });
    expect(result).toMatchObject({ intents, model: "fallback" });
    expect(admitFallback.mock.calls).toEqual([["fallback"]]);
    expect(generate.mock.calls.map(([request]) => request.model)).toEqual(["primary", "fallback"]);
  });

  it("rejects without inventing intents when every model returns invalid output", async () => {
    generate.mockResolvedValue({ output: { asked: ["nonsense"], decision: "advance" }, usage });
    const { classifyLevelOneIntents } = await import("@/lib/ai/level-one");
    await expect(classifyLevelOneIntents(buildInput(), { actor, preadmitted: admission("primary"), admitFallback: async (model) => admission(model) })).rejects.toThrow();
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("sends the criteria and message but never the hidden lead facts", () => {
    const scenario = buildScenario();
    const { system, prompt } = buildLevelOneIntentPrompt({ criteria: scenario.icp.criteria, message: "Vocês têm orçamento?", history: [] });
    const sent = `${system}\n${prompt}`;
    expect(sent).toContain("Sem orçamento");
    expect(sent).toContain("Vocês têm orçamento?");
    expect(sent).not.toContain(String(HIDDEN_SIZE));
    expect(sent).not.toContain("failing");
    expect(sent).not.toContain('"segment"');
  });
});

describe("level one lead reply", () => {
  it("states only revealed facts in the reply prompt", () => {
    const scenario = buildScenario();
    const build = (revealed: string[]) => buildLevelOneReplyPrompt({ persona: personaContext, company: scenario.identity.company.name,
      facts: revealedIcpFacts(scenario, revealed), history: [], message: "Oi", firstTurn: true });
    expect(build([]).prompt).not.toContain(String(HIDDEN_SIZE));
    expect(build(["sales-team-size"]).prompt).toContain(String(HIDDEN_SIZE));
    expect(build([]).system).toContain(scenario.identity.company.name);
  });

  it("forwards each partial and admits every candidate before invoking it", async () => {
    stream.mockReturnValueOnce(streamed(["Olá", "Olá", "Olá, sou a Ana."]));
    const onPartial = vi.fn();
    const admitReply = vi.fn(async (model: string) => admission(model));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput(), { actor, personaContext, revealedFactIds: [], admitReply, onPartial });
    expect(result).toMatchObject({ leadReplyText: "Olá, sou a Ana.", model: "primary" });
    expect(onPartial.mock.calls).toEqual([[{ leadReplyText: "Olá" }], [{ leadReplyText: "Olá, sou a Ana." }]]);
    expect(admitReply.mock.calls).toEqual([["primary"]]);
  });

  it("moves to the next model with a new admission when the first fails", async () => {
    stream.mockReturnValueOnce(streamed([], undefined)).mockReturnValueOnce(streamed(["Certo."]));
    const admitReply = vi.fn(async (model: string) => admission(model));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput(), { actor, personaContext, revealedFactIds: [], admitReply });
    expect(result.model).toBe("fallback");
    expect(admitReply.mock.calls).toEqual([["primary"], ["fallback"]]);
  });
});

describe("level one simulator path", () => {
  it("rejects without live AI", async () => {
    vi.stubEnv("AI_LIVE_MODE", "false");
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    await expect(simulateLeadResponse(buildInput(), { actor, admitReply: async (model) => admission(model) })).rejects.toThrow("Level one requires live AI");
    expect(stream).not.toHaveBeenCalled();
  });

  it("rejects when every model fails, with no deterministic fallback result", async () => {
    stream.mockImplementation(() => streamed([], undefined));
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    await expect(simulateLeadResponse(buildInput(), { actor, admitReply: async (model) => admission(model) })).rejects.toThrow();
    expect(stream).toHaveBeenCalledTimes(2);
  });

  it("merges the AI reply, usage and intents into the deterministic evaluation", async () => {
    stream.mockReturnValueOnce(streamed(["Somos B2B."]));
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const evaluation = await simulateLeadResponse(buildInput({ intents }), { actor, admitReply: async (model) => admission(model) });
    expect(evaluation).toMatchObject({ leadReplyText: "Somos B2B.", modelUsed: "primary", intents, promptTokens: 10, completionTokens: 5, usageAccounted: true });
    expect(evaluation.aiFallbackReason).toBeUndefined();
  });
});
