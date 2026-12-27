import "./support/ai-quota-mocks";
import { NoObjectGeneratedError } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { demoTenant, demoTenantConfig, demoUsers } from "@/constants/demo";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario } from "@/helpers/game/scenarios";
import { buildLevelOneIntentPrompt, buildLevelOneOpeningFallback, buildLevelOneOpeningPrompt, buildLevelOneReplyPrompt } from "@/helpers/ai/level-one-prompts";
import { revealedIcpFacts } from "@/helpers/game/icp-evidence";
import { createInitialJourney } from "@/helpers/game/pedagogy";
import { levelOneIntentsSchema } from "@/lib/validation/simulation";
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
    contact: { name: "Ana", role: "Head" } });
  return { ...base, icp: { ...base.icp!, size: HIDDEN_SIZE, failing: "redFlag:0" } } as PedagogyScenario & { icp: IcpScenarioFacts };
}

function buildInput(overrides: Partial<SimulationInput> = {}): SimulationInput {
  const user = demoUsers[1];
  return { tenant: demoTenant, tenantConfig: demoTenantConfig, user, journey: { ...createInitialJourney(user.id), currentLevel: 1, phase: "simulation" },
    levelId: 1, phase: "simulation", sessionId: "session-n1", message: "Qual o segmento?", scenario: buildScenario(), ...overrides };
}

const personaContext = buildSimulationPersonaContext({ seed: "n1", levelId: 1, phase: "simulation", lead: buildLeadIdentity({ seed: "n1", levelId: 1 }) });
const admission = (model: string) => ({ turnId: "turn", attemptId: crypto.randomUUID(), model });

function streamed(partials: string[], final = partials.at(-1), disclosures?: Array<{ factId: string; state: "confirmed" | "denied" | "unclear"; quote: string }>, purchase?: Record<string, string>) {
  return {
    partialOutputStream: (async function* () { for (const leadReplyText of partials) yield { leadReplyText }; })(),
    output: final ? Promise.resolve({ leadReplyText: final, ...(disclosures ? { disclosures } : {}), ...(purchase ? { purchase } : {}) }) : Promise.reject(new Error("invalid")),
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
  it("descreve o motivo como uma lista única de valores, que todo provedor aceita", () => {
    const { reason } = z.toJSONSchema(levelOneIntentsSchema).properties as Record<string, unknown>;
    expect(reason).toEqual({ type: "string", enum: ["segment", "size", "redFlag:0", "redFlag:1", "redFlag:2", "none"] });
  });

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
    const build = (revealed: string[]) => buildLevelOneReplyPrompt({ persona: personaContext, scenario,
      facts: revealedIcpFacts(scenario, revealed), history: [], message: "Oi" });
    expect(build([]).prompt).not.toContain(String(HIDDEN_SIZE));
    expect(build(["sales-team-size"]).prompt).toContain(String(HIDDEN_SIZE));
  });

  it("tells only a reseller that it buys to resell, and only after that fact is revealed", () => {
    const scenario = buildScenario();
    const criteria = { ...scenario.icp.criteria, redFlags: ["Revenda buscando preço de atacado"] };
    const system = (failing: "redFlag:0" | null, revealed: string[]) => {
      const current = { ...scenario, icp: { ...scenario.icp, criteria, segment: "B2B" as const, failing } };
      return buildLevelOneReplyPrompt({ persona: personaContext, scenario: current, facts: revealedIcpFacts(current, revealed), history: [], message: "Oi" }).system;
    };
    expect(system("redFlag:0", ["red-flag:0"])).toMatch(/revender/);
    expect(system("redFlag:0", ["customer-segment"])).not.toMatch(/revend|atacado/i);
    expect(system(null, ["red-flag:0"])).not.toMatch(/revender/);
  });

  it("lets a lead be in no hurry, except in a sale where it has a date to complain about later", () => {
    const scenario = buildScenario();
    const system = (sale?: object) => buildLevelOneReplyPrompt({ persona: personaContext,
      scenario: { ...scenario, ...(sale ? { sale } : {}), icp: { ...scenario.icp, answers: { delivery: "6 dias" } } } as typeof scenario, facts: { redFlags: [] }, history: [], message: "Oi" }).system;
    expect(system()).toMatch(/ou diga claramente que não há pressa/);
    expect(system({ facts: { budget: 1700, deadlineDays: 6, decider: "a chefia da área" } })).toMatch(/nunca diga que não há pressa/);
  });

  it("leaves the drawn need out of the reply, so the lead keeps the motive of its own opening", () => {
    const scenario = buildScenario();
    const reply = (segment: "B2B" | "B2C") => buildLevelOneReplyPrompt({ persona: personaContext,
      scenario: { ...scenario, context: { ...scenario.context, need: "Editar vídeo" }, icp: { ...scenario.icp, segment } },
      facts: { redFlags: [] }, history: [], message: "Oi" }).system;
    expect(reply("B2B")).toContain(scenario.context.market);
    expect(reply("B2B")).not.toContain("Editar vídeo");
    expect(reply("B2B")).toContain(scenario.identity.company.name);
    expect(reply("B2C")).not.toContain(scenario.identity.company.name);
  });

  it("gives the opening the persona and what the company offers, but never the hidden ICP facts", () => {
    const scenario = { ...buildScenario(), context: { ...buildScenario().context, offering: "Editar vídeo; Rodar jogos" } };
    const { system, prompt } = buildLevelOneOpeningPrompt({ persona: personaContext, scenario });
    const sent = `${system}\n${prompt}`;
    expect(sent).toContain(scenario.context.market);
    expect(sent).toContain("Editar vídeo; Rodar jogos");
    expect(sent).toContain(personaContext.persona.name);
    expect(sent).toContain(personaContext.persona.role);
    expect(sent).toContain(scenario.identity.company.name);
    expect(sent).not.toContain(String(HIDDEN_SIZE));
    expect(sent).not.toContain("Sem orçamento");
  });

  it("builds a template opening with or without a drawn need, never naming the company", () => {
    const scenario = buildScenario();
    const withNeed = buildLevelOneOpeningFallback({ ...scenario, context: { ...scenario.context, need: "Editar vídeo" } });
    const withoutNeed = buildLevelOneOpeningFallback({ ...scenario, context: { market: scenario.context.market, offering: "" } });
    expect(withNeed).toContain("Editar vídeo");
    expect(withoutNeed.trim().length).toBeGreaterThan(0);
    expect(`${withNeed}${withoutNeed}`).not.toContain(scenario.identity.company.name);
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

  it("accepts disclosures only when their fact was asked and the quoted text appears in the reply", async () => {
    const leadReplyText = "Somos uma empresa B2B.";
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "customer-segment", state: "confirmed", quote: "empresa B2B" },
      { factId: "sales-team-size", state: "confirmed", quote: "empresa B2B" },
    ]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput({ intents }), { actor, personaContext,
      revealedFactIds: ["customer-segment", "sales-team-size"], admitReply: async (model) => admission(model) });
    expect(result.disclosedFactIds).toEqual(["customer-segment"]);
  });

  it("promotes an unclear disclosure when the quoted phrase confirms the fact", async () => {
    const leadReplyText = "Somos uma empresa B2B.";
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "customer-segment", state: "unclear", quote: "empresa B2B" },
    ]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const missedQuestion: LevelOneIntents = { asked: [], decision: "none", reason: "none", respectful: true };
    const result = await generateLevelOneReply(buildInput({ intents: missedQuestion }), { actor, personaContext,
      revealedFactIds: ["customer-segment"], admitReply: async (model) => admission(model) });
    expect(result.disclosedFactIds).toEqual(["customer-segment"]);
  });

  it("keeps the fact pending when an unclear disclosure quotes a vague phrase", async () => {
    const leadReplyText = "Não sei ainda.";
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "customer-segment", state: "unclear", quote: "não sei ainda" },
    ]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput({ intents }), { actor, personaContext,
      revealedFactIds: ["customer-segment"], admitReply: async (model) => admission(model) });
    expect(result.disclosedFactIds).toEqual([]);
  });

  it("returns a feedback-only fact for an embedded vague answer without making it evidence", async () => {
    const leadReplyText = "Meu orçamento é por volta de R$ 800 por máquina.";
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "red-flag:0", state: "unclear", quote: "por volta de R$ 800 por máquina" },
    ]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput({ intents: { ...intents, asked: [] } }), { actor, personaContext,
      revealedFactIds: ["red-flag:0"], admitReply: async (model) => admission(model) });
    expect(result.feedbackOnlyFactIds).toEqual(["red-flag:0"]);
    expect(result.disclosedFactIds).toEqual([]);
  });

  it("keeps the segment pending when the quote does not name the lead's segment", async () => {
    const leadReplyText = "Isso mesmo, fazemos isso.";
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "customer-segment", state: "confirmed", quote: "fazemos isso" },
    ]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput({ intents }), { actor, personaContext,
      revealedFactIds: ["customer-segment"], admitReply: async (model) => admission(model) });
    expect(result.disclosedFactIds).toEqual([]);
  });

  it.each([
    ["accepts", "a lone question whose answer was cited from an earlier turn", ["segment"], "Sim, para a empresa.", ["customer-segment"]],
    ["rejects", "a lone question whose current answer does not confirm the fact", ["segment"], "Já respondi isso.", []],
    ["accepts", "a double question when the reply names the segment", ["segment", "redFlag:0"], "Sim, para a empresa.", ["customer-segment"]],
    ["rejects", "a double question when the reply does not name the segment", ["segment", "redFlag:0"], "Sim, é isso mesmo.", []],
    ["rejects", "an earlier answer about a criterion that was not asked", [], "Sim, para a empresa.", []],
  ] as const)("%s %s", async (_verb, _case, asked, leadReplyText, expected) => {
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "customer-segment", state: "confirmed", quote: "Somos uma empresa." },
    ]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput({ intents: { ...intents, asked: [...asked] } }), { actor, personaContext,
      revealedFactIds: ["customer-segment"], admitReply: async (model) => admission(model) });
    expect(result.disclosedFactIds).toEqual(expected);
    if (expected.length) expect(result.disclosures).toEqual([{ factId: "customer-segment", state: "confirmed", quote: leadReplyText }]);
  });

  describe("quem vai usar a compra, dito sem ninguém perguntar", () => {
    const quote = "É para o time de vendas.";
    async function replyWith(purchase: { use: string; quote: string }, disclosures: Parameters<typeof streamed>[2] = []) {
      stream.mockReturnValueOnce(streamed([quote], quote, disclosures, { topic: "who-will-use", tone: "stated", ...purchase }));
      const scenario = buildScenario();
      const icp = { ...scenario.icp, segment: "B2B" as const, failing: null, criteria: { ...criteria, redFlags: ["Revenda ou distribuidor"] } };
      const { generateLevelOneReply } = await import("@/lib/ai/level-one");
      return generateLevelOneReply(buildInput({ intents: { ...intents, asked: [] }, scenario: { ...scenario, icp } }),
        { actor, personaContext, revealedFactIds: [], admitReply: async (model) => admission(model) });
    }

    it("responde o segmento e a revenda com a fala do lead", async () => {
      const result = await replyWith({ use: "company-use", quote });
      expect(result.disclosedFactIds).toEqual(["customer-segment", "red-flag:0"]);
      expect(result.disclosures.map((item) => item.quote)).toEqual([quote, quote]);
    });

    it("substitui a resposta que a validação literal recusou, sem marcá-la como vaga", async () => {
      const result = await replyWith({ use: "company-use", quote }, [{ factId: "customer-segment", state: "unclear", quote }]);
      expect(result.disclosures).toHaveLength(2);
      expect(result.disclosedFactIds).toEqual(["customer-segment", "red-flag:0"]);
      expect(result.feedbackOnlyFactIds).toEqual([]);
    });

    it("não perde a fala do lead quando a IA devolve um valor desconhecido", async () => {
      const result = await replyWith({ use: "outro", quote });
      expect(result).toMatchObject({ leadReplyText: quote, disclosedFactIds: [], model: "primary" });
    });
  });

  it("pede ao provedor um formato em que todo campo é obrigatório, como a Groq exige", async () => {
    stream.mockReturnValueOnce(streamed(["Certo."]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    await generateLevelOneReply(buildInput(), { actor, personaContext, revealedFactIds: [], admitReply: async (model) => admission(model) });
    type Node = { properties?: Record<string, Node>; items?: Node; required?: string[] };
    const { schema } = await stream.mock.calls[0][0].output.responseFormat as { schema: Node };
    const nodes = [schema, schema.properties!.purchase, schema.properties!.disclosures.items!];
    for (const { properties, required } of nodes) expect(new Set(required)).toEqual(new Set(Object.keys(properties!)));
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

describe("level one lead reply when the provider is overloaded", () => {
  it("moves to the next model when the first fails without reporting usage", async () => {
    stream.mockReturnValueOnce({
      partialOutputStream: (async function* () { throw new Error("Service temporarily overloaded"); })(),
      output: Promise.reject(new Error("No output generated")),
      totalUsage: Promise.resolve({ inputTokens: undefined, outputTokens: undefined }),
    }).mockReturnValueOnce(streamed(["Certo."]));
    const { generateLevelOneReply } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneReply(buildInput(), { actor, personaContext, revealedFactIds: [], admitReply: async (model) => admission(model) });
    expect(result).toMatchObject({ leadReplyText: "Certo.", model: "fallback" });
  });
});

describe("level one simulator path", () => {
  it("rejects without live AI", async () => {
    vi.stubEnv("AI_LIVE_MODE", "false");
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    await expect(simulateLeadResponse(buildInput(), { actor, admitReply: async (model) => admission(model) })).rejects.toThrow("This level requires live AI");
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

  it("re-evaluates N1 evidence from the validated lead response", async () => {
    const leadReplyText = "Somos uma empresa B2B.";
    const askedSegment: LevelOneIntents = { asked: ["segment"], decision: "none", reason: "none", respectful: true };
    stream.mockReturnValueOnce(streamed([leadReplyText], leadReplyText, [
      { factId: "customer-segment", state: "confirmed", quote: "empresa B2B" },
    ]));
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const evaluation = await simulateLeadResponse(buildInput({ intents: askedSegment, sourceTurnId: "reply-turn" }), {
      actor, revealedFactIds: ["customer-segment"], admitReply: async (model) => admission(model),
    });
    expect(evaluation.disclosedFactIds).toEqual(["customer-segment"]);
    expect(evaluation.failureCodes).not.toContain("missing:n1.segment-confirmed");
    expect(evaluation.evidenceIds?.some((id) => id.includes("n1.segment-confirmed:observed"))).toBe(true);
  });

  it("keeps only the validated quotes of the lead in the evaluation", async () => {
    const reply = "Compro para a minha empresa. Sobre orçamento, não sei ainda.";
    stream.mockReturnValueOnce(streamed([reply], reply, [
      { factId: "customer-segment", state: "confirmed", quote: " Compro para a minha empresa. " },
      { factId: "red-flag:0", state: "unclear", quote: "não sei ainda" }]));
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const evaluation = await simulateLeadResponse(buildInput({ intents }), { actor, admitReply: async (model) => admission(model) });
    expect(evaluation.disclosures).toEqual([{ factId: "customer-segment", quote: "Compro para a minha empresa." }]);
  });
});

describe("level one opening", () => {
  const openingInput = () => ({ scenario: buildScenario(), personaContext, sessionId: "session-n1-opening" });

  it("streams the opening with its own admission and forwards partials", async () => {
    stream.mockReturnValueOnce(streamed(["Oi!", "Oi! Vocês montam PC?"]));
    const onPartial = vi.fn();
    const { generateLevelOneOpening } = await import("@/lib/ai/level-one");
    const result = await generateLevelOneOpening(openingInput(), { actor, onPartial });
    expect(result).toMatchObject({ leadReplyText: "Oi! Vocês montam PC?", model: "primary" });
    expect(onPartial).toHaveBeenLastCalledWith({ leadReplyText: "Oi! Vocês montam PC?" });
  });

  it("moves to the next model after a failure and rejects when all fail", async () => {
    stream.mockReturnValueOnce(streamed([], undefined)).mockReturnValueOnce(streamed(["Oi!"]));
    const { generateLevelOneOpening } = await import("@/lib/ai/level-one");
    expect((await generateLevelOneOpening(openingInput(), { actor })).model).toBe("fallback");
    stream.mockImplementation(() => streamed([], undefined));
    await expect(generateLevelOneOpening(openingInput(), { actor })).rejects.toThrow();
  });
});
