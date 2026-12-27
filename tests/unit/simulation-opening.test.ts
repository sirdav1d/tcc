import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openSimulationConversation, type SimulationOpeningDependencies } from "@/actions/simulation-opening";
import { AI_BUSY_RETRY_MS, AI_BUSY_WAIT_LIMIT_MS } from "@/constants/ai";
import { demoTenantConfig } from "@/constants/demo";
import { LEVEL_ONE_CONSUMER_ROLES, PERSONAS } from "@/constants/personas";
import { meetingSlots } from "@/helpers/game/handoff";
import { buildLeadIdentity } from "@/helpers/game/personas";
import { buildSaleSkeleton, withVoice } from "@/helpers/game/opportunity-case";
import { reserveNegotiation } from "@/helpers/game/reserve-cases";
import { reserveSaleVoice } from "@/helpers/ai/opportunity-prompts";
import { buildLevelOneOpeningFallback } from "@/helpers/ai/level-one-prompts";
import { AiUsageError } from "@/lib/ai/usage-error";
import { SimulationStateConflict } from "@/lib/supabase/simulation-store";
import { buildSdrActor } from "./support/actors";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { leadCase, caseOpening } from "./support/lead-case";
import { negotiation, negotiationOpening } from "./support/negotiation";
import type { IcpSegment, TenantConfig } from "@/types/domain";
import type { SaleSkeleton, SaleVoice } from "@/types/pedagogy";

vi.mock("@/helpers/game/opportunity-case", () => ({ buildSaleSkeleton: vi.fn(), withVoice: vi.fn((skeleton: SaleSkeleton, voice: SaleVoice) => ({ icp: skeleton.icp, sale: { facts: skeleton.facts, objectionLine: voice.objection } })) }));

const actor = buildSdrActor();
const sessionId = "11111111-1111-4111-8111-111111111111";
const usage = { promptTokens: 1, completionTokens: 1, durationMs: 1, ttfbMs: 1, estimatedCostUsd: null };

function build() {
  const preparation = { kind: "pending" as const, attempt: buildAttempt({ levelId: 1 }), context: { scenarioSnapshot: { seed: "opening-seed", levelId: 1 as const, phase: "simulation" as const,
    tenantConfig: { ...demoTenantConfig, productPainPoints: ["Editar vídeo"], icpCriteria: { segments: ["B2C" as const], size: null, redFlags: [] }, version: "v" }, persona: null } } };
  const deps = { prepareSimulationOpening: vi.fn().mockResolvedValue(preparation), commitSimulationOpening: vi.fn().mockResolvedValue(buildAttempt({ levelId: 1, stateVersion: 1 })),
    getPreviousSimulationLead: vi.fn().mockResolvedValue(null), readJourneyV2: vi.fn().mockResolvedValue(buildJourney({ currentLevel: 1, phase: "simulation" })),
    generateLevelOneOpening: vi.fn().mockResolvedValue({ leadReplyText: "Oi!", model: "primary", usage }) };
  return deps;
}
let deps: ReturnType<typeof build>;
const run = (events = {}) => openSimulationConversation({ actor, sessionId }, events, deps as unknown as SimulationOpeningDependencies);

describe("level one opening orchestration", () => {
  beforeEach(() => { deps = build(); vi.spyOn(console, "error").mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());

  it("draws a consumer lead for a B2C segment, streams the AI opening and commits all three", async () => {
    // With a single-segment ICP, a mismatched draw flips the segment, so this journey's win must draw an approvable lead.
    deps.readJourneyV2.mockResolvedValue(buildJourney({ currentLevel: 1, phase: "simulation", consecutiveSimulationWins: 1 }));
    const generate = deps.generateLevelOneOpening;
    generate.mockImplementation(async (_input, options) => { await options.onPartial?.({ leadReplyText: "Oi!" }); return { leadReplyText: "Oi! Vocês montam PC?", model: "primary", usage }; });
    const onLead = vi.fn(); const onPartial = vi.fn();
    const result = await run({ onLead, onPartial });
    const commit = deps.commitSimulationOpening.mock.calls[0][1];
    expect(LEVEL_ONE_CONSUMER_ROLES.map((role) => role.title)).toContain(commit.persona.persona.role);
    expect(commit.scenario.identity.contact.name).toBe(commit.persona.persona.name);
    expect(commit.scenario.context.need).toBe("Editar vídeo");
    expect(commit.opening).toEqual({ text: "Oi! Vocês montam PC?", model: "primary" });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ sessionId }), expect.objectContaining({ actor }));
    expect(onLead).toHaveBeenCalledWith({ name: commit.persona.persona.name });
    expect(onLead.mock.invocationCallOrder[0]).toBeLessThan(generate.mock.invocationCallOrder[0]);
    expect(onPartial).toHaveBeenCalledWith({ leadReplyText: "Oi!" });
    expect(result).toEqual({ attempt: await deps.commitSimulationOpening.mock.results[0].value, openingText: "Oi! Vocês montam PC?" });
  });
  it.each([new Error("Level one AI unavailable"), new AiUsageError("ai-operation-active"), new AiUsageError("ai-limit-reached")])("commits the template opening when generation fails with %s", async (error) => {
    deps.generateLevelOneOpening.mockRejectedValue(error);
    const result = await run();
    const { opening, scenario } = deps.commitSimulationOpening.mock.calls[0][1];
    expect(opening).toEqual({ text: buildLevelOneOpeningFallback(scenario), model: "template" });
    expect(result.openingText).toBe(opening.text);
  });
  it("returns an existing opening without drawing, generating or committing", async () => {
    deps.prepareSimulationOpening.mockResolvedValue({ kind: "opened", attempt: buildAttempt({ levelId: 1 }) });
    expect(await run()).toEqual({ attempt: buildAttempt({ levelId: 1 }) });
    expect(deps.generateLevelOneOpening).not.toHaveBeenCalled(); expect(deps.commitSimulationOpening).not.toHaveBeenCalled();
  });
  it("excludes the previous lead of the level", async () => {
    const drawn = buildLeadIdentity({ seed: "opening-seed", levelId: 1, roles: LEVEL_ONE_CONSUMER_ROLES });
    deps.getPreviousSimulationLead.mockResolvedValue({ name: drawn.name, disc: drawn.disc });
    await run();
    expect(deps.getPreviousSimulationLead).toHaveBeenCalledWith(actor, { levelId: 1, sessionId });
    const { persona } = deps.commitSimulationOpening.mock.calls[0][1].persona;
    expect(persona.disc).not.toBe(drawn.disc);
    expect(persona.name.split(" ")[0]).not.toBe(drawn.name.split(" ")[0]);
  });
  it("draws two mismatched leads over four wins and keeps persona and segment coherent", async () => {
    const preparation = await deps.prepareSimulationOpening();
    preparation.context.scenarioSnapshot.tenantConfig.icpCriteria = { segments: ["B2B"], size: null, redFlags: [] };
    const consumerRoles = LEVEL_ONE_CONSUMER_ROLES.map((role) => role.title);
    const mismatched: boolean[] = [];
    for (const consecutiveSimulationWins of [0, 1, 2, 3]) {
      deps.readJourneyV2.mockResolvedValue(buildJourney({ currentLevel: 1, phase: "simulation", consecutiveSimulationWins }));
      await run();
      const { scenario, persona } = deps.commitSimulationOpening.mock.calls.at(-1)![1];
      expect(consumerRoles.includes(persona.persona.role)).toBe(scenario.icp.segment === "B2C");
      mismatched.push(scenario.icp.failing !== null);
    }
    expect(mismatched.filter(Boolean)).toHaveLength(2);
  });
  it("returns the committed opening when another write won the race", async () => {
    const message = { id: `${sessionId}:opening`, role: "assistant" as const, content: "Texto de outra aba" };
    deps.commitSimulationOpening.mockResolvedValue(buildAttempt({ levelId: 1, stateVersion: 1, messages: [message] }));
    expect((await run()).openingText).toBe("Texto de outra aba");
  });
  it("propagates a state conflict from the commit", async () => {
    deps.commitSimulationOpening.mockRejectedValue(new SimulationStateConflict(null));
    await expect(run()).rejects.toBeInstanceOf(SimulationStateConflict);
  });
});

function buildLevelTwo(icpCriteria: TenantConfig["icpCriteria"] = { segments: ["B2B"], size: null, redFlags: [] }) {
  const preparation = { kind: "pending" as const, attempt: buildAttempt({ levelId: 2 }), context: { scenarioSnapshot: { seed: "opening-seed", levelId: 2 as const, phase: "simulation" as const,
    tenantConfig: { ...demoTenantConfig, productPainPoints: ["Editar vídeo", "Rodar jogos"], icpCriteria, version: "v" }, persona: null } } };
  return { prepareSimulationOpening: vi.fn().mockResolvedValue(preparation), commitSimulationOpening: vi.fn().mockResolvedValue(buildAttempt({ levelId: 2, stateVersion: 1 })),
    getPreviousSimulationLead: vi.fn().mockResolvedValue(null), getRecentLeadOpenings: vi.fn().mockResolvedValue(["Oi, abertura antiga"]),
    readJourneyV2: vi.fn().mockResolvedValue(buildJourney({ currentLevel: 2, phase: "simulation" })),
    generateLevelOneOpening: vi.fn(), generateLeadCase: vi.fn().mockResolvedValue({ leadCase, openingText: caseOpening, usage, model: "primary" }) };
}

describe("level two opening orchestration", () => {
  let levelTwo: ReturnType<typeof buildLevelTwo>;
  const runLevelTwo = (events = {}) => openSimulationConversation({ actor, sessionId }, events, levelTwo as unknown as SimulationOpeningDependencies);
  beforeEach(() => { levelTwo = buildLevelTwo(); vi.spyOn(console, "error").mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());

  it("commits the scenario with the written case and the opening from the model", async () => {
    await runLevelTwo();
    const commit = levelTwo.commitSimulationOpening.mock.calls[0][1];
    expect(commit.scenario.leadCase).toEqual(leadCase);
    expect(commit.scenario.segment).toBe("B2B");
    expect(commit.scenario.context.need).toBeUndefined();
    expect(commit.opening).toEqual({ text: caseOpening, model: "primary" });
  });
  it("asks the model for the company, the drawn pain, the request and the recent openings", async () => {
    await runLevelTwo();
    const [input] = levelTwo.generateLeadCase.mock.calls[0];
    expect(input).toMatchObject({ sessionId, company: expect.objectContaining({ market: demoTenantConfig.market }), recentOpenings: ["Oi, abertura antiga"] });
    expect(["Editar vídeo", "Rodar jogos"]).toContain(input.pain);
    expect(typeof input.requestFits).toBe("boolean");
    expect(levelTwo.generateLeadCase).toHaveBeenCalledWith(expect.anything(), { actor });
  });
  it("returns the opening text without the case", async () => {
    const result = await runLevelTwo();
    const serialised = JSON.stringify(result);
    expect(result.openingText).toBe(caseOpening);
    expect(serialised).not.toContain(leadCase.need);
    expect(serialised).not.toContain(leadCase.reason);
    expect(serialised).not.toContain(leadCase.clues[0].fact);
  });
  it("emits the lead before the AI call and never streams partial text", async () => {
    const onLead = vi.fn(); const onPartial = vi.fn();
    await runLevelTwo({ onLead, onPartial });
    expect(onLead).toHaveBeenCalledWith({ name: levelTwo.commitSimulationOpening.mock.calls[0][1].persona.persona.name });
    expect(onLead.mock.invocationCallOrder[0]).toBeLessThan(levelTwo.generateLeadCase.mock.invocationCallOrder[0]);
    expect(onPartial).not.toHaveBeenCalled();
  });
  it("draws a consumer lead when the ICP is only B2C", async () => {
    levelTwo = buildLevelTwo({ segments: ["B2C"], size: null, redFlags: [] });
    await runLevelTwo();
    const commit = levelTwo.commitSimulationOpening.mock.calls[0][1];
    expect(commit.scenario.segment).toBe("B2C");
    expect(LEVEL_ONE_CONSUMER_ROLES.map((role) => role.title)).toContain(commit.persona.persona.role);
  });
  it("falls back to B2B without an ICP", async () => {
    levelTwo = buildLevelTwo(null);
    await runLevelTwo();
    expect(levelTwo.commitSimulationOpening.mock.calls[0][1].scenario.segment).toBe("B2B");
  });
  it("never draws a B2C lead for a B2B-only ICP over four wins", async () => {
    const consumerRoles = LEVEL_ONE_CONSUMER_ROLES.map((role) => role.title);
    for (const consecutiveSimulationWins of [0, 1, 2, 3]) {
      levelTwo.readJourneyV2.mockResolvedValue(buildJourney({ currentLevel: 2, phase: "simulation", consecutiveSimulationWins }));
      await runLevelTwo();
      const { scenario, persona } = levelTwo.commitSimulationOpening.mock.calls.at(-1)![1];
      expect(scenario.segment).toBe("B2B");
      expect(consumerRoles).not.toContain(persona.persona.role);
    }
  });
  it("opens with a reserve case when every model fails", async () => {
    levelTwo.generateLeadCase.mockRejectedValue(new Error("Lead AI unavailable"));
    const result = await runLevelTwo();
    const commit = levelTwo.commitSimulationOpening.mock.calls[0][1];
    expect(commit.opening).toEqual({ text: result.openingText, model: "template" });
    expect(commit.scenario.leadCase.clues).toHaveLength(6);
  });
  it("tells the seller about the monthly limit instead of opening a conversation that cannot go on", async () => {
    levelTwo.generateLeadCase.mockRejectedValue(new AiUsageError("ai-limit-reached"));
    await expect(runLevelTwo()).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(levelTwo.commitSimulationOpening).not.toHaveBeenCalled();
  });
});

function buildLevelThree(registered: { offerConditions?: string[] } = {}) {
  const tenantConfig = { ...demoTenantConfig, offerConditions: undefined as string[] | undefined, ...registered, productPainPoints: ["Editar vídeo", "Rodar jogos"], commonObjections: ["Preço", "Falta de tempo"], averageTicket: 1500, icpCriteria: { segments: ["B2B" as const], size: null, redFlags: [] }, version: "v" };
  const preparation = { kind: "pending" as const, attempt: buildAttempt({ levelId: 3 }), context: { scenarioSnapshot: { seed: "opening-seed", levelId: 3 as const, phase: "simulation" as const, tenantConfig, persona: null } } };
  return { prepareSimulationOpening: vi.fn().mockResolvedValue(preparation), commitSimulationOpening: vi.fn().mockResolvedValue(buildAttempt({ levelId: 3, stateVersion: 1 })),
    getPreviousSimulationLead: vi.fn().mockResolvedValue(null), getRecentLeadOpenings: vi.fn().mockResolvedValue(["Oi, abertura antiga"]),
    readJourneyV2: vi.fn().mockResolvedValue(buildJourney({ currentLevel: 3, phase: "simulation" })),
    generateLevelOneOpening: vi.fn(), generateLeadCase: vi.fn(),
    generateNegotiationCase: vi.fn().mockResolvedValue({ negotiation, openingText: negotiationOpening, usage: { promptTokens: 1, completionTokens: 1, durationMs: 1, ttfbMs: 1, estimatedCostUsd: null }, model: "primary" }) };
}

describe("level three opening orchestration", () => {
  let levelThree: ReturnType<typeof buildLevelThree>;
  const runLevelThree = (events = {}) => openSimulationConversation({ actor, sessionId }, events, levelThree as unknown as SimulationOpeningDependencies);
  beforeEach(() => { levelThree = buildLevelThree(); vi.spyOn(console, "error").mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());

  it("commits the written case on the scenario and only the objection in the conversation", async () => {
    const result = await runLevelThree();
    const commit = levelThree.commitSimulationOpening.mock.calls[0][1];
    expect(commit.scenario.negotiation).toEqual(negotiation);
    expect(commit.opening).toEqual({ text: negotiationOpening, model: "primary" });
    expect(result.openingText).toBe(negotiationOpening);
  });

  it("draws the objection from the company's objections and the price around the average ticket", async () => {
    await runLevelThree();
    const [input] = levelThree.generateNegotiationCase.mock.calls[0];
    expect(["Preço", "Falta de tempo"]).toContain(input.objection);
    expect(["Editar vídeo", "Rodar jogos"]).toContain(input.pain);
    expect(input.price).toBeGreaterThanOrEqual(1050);
    expect(input.price).toBeLessThanOrEqual(1950);
    expect(input.drawn).toBeNull();
    expect(input).toMatchObject({ sessionId, recentOpenings: ["Oi, abertura antiga"], company: expect.objectContaining({ market: demoTenantConfig.market }) });
    expect(levelThree.generateNegotiationCase).toHaveBeenCalledWith(expect.anything(), { actor });
  });

  it("sends two literal objections over four wins", async () => {
    const literal: boolean[] = [];
    for (const consecutiveSimulationWins of [0, 1, 2, 3]) {
      levelThree.readJourneyV2.mockResolvedValue(buildJourney({ currentLevel: 3, phase: "simulation", consecutiveSimulationWins }));
      await runLevelThree();
      literal.push(levelThree.generateNegotiationCase.mock.calls.at(-1)![0].literal);
    }
    expect(literal.filter(Boolean)).toHaveLength(2);
  });

  it("emits the lead before the AI call", async () => {
    const onLead = vi.fn();
    await runLevelThree({ onLead });
    expect(onLead.mock.invocationCallOrder[0]).toBeLessThan(levelThree.generateNegotiationCase.mock.invocationCallOrder[0]);
  });

  it("opens with a reserve case about the drawn objection when every model fails", async () => {
    levelThree.generateNegotiationCase.mockRejectedValue(new Error("Lead AI unavailable"));
    const result = await runLevelThree();
    const [input] = levelThree.generateNegotiationCase.mock.calls[0];
    const commit = levelThree.commitSimulationOpening.mock.calls[0][1];
    expect(commit.opening).toEqual({ text: result.openingText, model: "template" });
    expect(commit.scenario.negotiation).toMatchObject({ objection: input.objection, offer: { price: input.price }, fictional: true });
  });
  it("tells the seller about the monthly limit instead of opening a conversation that cannot go on", async () => {
    levelThree.generateNegotiationCase.mockRejectedValue(new AiUsageError("ai-limit-reached"));
    await expect(runLevelThree()).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(levelThree.commitSimulationOpening).not.toHaveBeenCalled();
  });

  const CONDITIONS = ["Garantia de 2 anos", "10 vezes sem juros", "Entrega em 3 dias úteis", "Instalação sem custo", "Troca em 48 horas", "5% de desconto no Pix"];
  const drawnWith = async (registered: { offerConditions?: string[] }) => {
    levelThree = buildLevelThree(registered);
    await runLevelThree();
    return levelThree.generateNegotiationCase.mock.calls[0][0].drawn as { conditions: Array<{ id: string; text: string }>; preferredId: string } | null;
  };
  it("plays with the three conditions the company registered", async () => {
    const drawn = await drawnWith({ offerConditions: CONDITIONS.slice(0, 3) });
    expect(drawn!.conditions.map(({ text }) => text).toSorted()).toEqual(CONDITIONS.slice(0, 3).toSorted());
  });
  it("draws four of the six registered conditions, and one of them should answer", async () => {
    const drawn = await drawnWith({ offerConditions: CONDITIONS });
    expect(drawn!.conditions).toHaveLength(4);
    for (const { text } of drawn!.conditions) expect(CONDITIONS).toContain(text);
    expect(drawn!.conditions.map(({ id }) => id)).toContain(drawn!.preferredId);
  });
  it.each([["two conditions", { offerConditions: CONDITIONS.slice(0, 2) }], ["no condition", { offerConditions: [] }], ["an old snapshot", {}]])("lets the AI write the conditions with %s", async (_, registered) => {
    expect(await drawnWith(registered)).toBeNull();
  });
  it("marks the reserve conditions as fictional even when the company registered its own", async () => {
    levelThree = buildLevelThree({ offerConditions: CONDITIONS.slice(0, 3) });
    levelThree.generateNegotiationCase.mockRejectedValue(new Error("Lead AI unavailable"));
    await runLevelThree();
    expect(levelThree.commitSimulationOpening.mock.calls[0][1].scenario.negotiation.fictional).toBe(true);
  });
  it("opens the reserve case in the voice of the drawn lead", async () => {
    levelThree.generateNegotiationCase.mockRejectedValue(new Error("Lead AI unavailable"));
    await runLevelThree();
    const { persona, scenario, opening } = levelThree.commitSimulationOpening.mock.calls[0][1];
    const { objection, offer } = scenario.negotiation;
    const expected = reserveNegotiation({ seed: sessionId, disc: persona.persona.disc, objection, market: demoTenantConfig.market, price: offer.price, recentOpenings: ["Oi, abertura antiga"] });
    expect(opening.text).toBe(expected.openingText);
  });
});

const saleSkeleton = (segment: IcpSegment): SaleSkeleton => ({
  icp: { criteria: { segments: ["B2B"], size: null, redFlags: [] }, segment, size: null, failing: segment === "B2B" ? null : "segment" },
  leadCase, negotiation: { ...negotiation, offer: { product: "", price: 1600, payment: "à vista", delivery: "em até 7 dias úteis" } },
  facts: { budget: 1480, decider: "Quem decide sou eu", deadlineDays: 14 }, pain: "Não consegue rodar jogos em alta resolução",
});
const saleVoice: SaleVoice = { opening: "Meus jogos travam. Vocês resolvem?", objection: "R$ 1.600 é caro.", product: "computador", routine: "Jogo todo dia.", closing: { won: "Fechado.", lost: "Fica para depois." } };

function buildLevelFour(segment: IcpSegment = "B2B") {
  const tenantConfig = { ...demoTenantConfig, offerConditions: undefined, version: "v" };
  const preparation = { kind: "pending" as const, attempt: buildAttempt({ levelId: 4 }), context: { scenarioSnapshot: { seed: "opening-seed", levelId: 4 as const, phase: "simulation" as const, tenantConfig, persona: null } } };
  vi.mocked(buildSaleSkeleton).mockReturnValue(saleSkeleton(segment));
  return { prepareSimulationOpening: vi.fn().mockResolvedValue(preparation), commitSimulationOpening: vi.fn().mockResolvedValue(buildAttempt({ levelId: 4, stateVersion: 1 })),
    getPreviousSimulationLead: vi.fn().mockResolvedValue(null), getRecentLeadOpenings: vi.fn().mockResolvedValue(["Oi, abertura antiga"]),
    readJourneyV2: vi.fn().mockResolvedValue(buildJourney({ currentLevel: 4, phase: "simulation" })),
    generateLevelOneOpening: vi.fn(), generateLeadCase: vi.fn(), generateNegotiationCase: vi.fn(), generateSaleVoice: vi.fn().mockResolvedValue({ voice: saleVoice, usage, model: "primary" }) };
}

describe("level four opening orchestration", () => {
  let levelFour: ReturnType<typeof buildLevelFour>;
  const runLevelFour = (events = {}) => openSimulationConversation({ actor, sessionId }, events, levelFour as unknown as SimulationOpeningDependencies);
  const committed = () => levelFour.commitSimulationOpening.mock.calls[0][1];
  beforeEach(() => { levelFour = buildLevelFour(); vi.spyOn(console, "error").mockImplementation(() => undefined); });
  afterEach(() => { vi.restoreAllMocks(); vi.mocked(withVoice).mockClear(); });

  it("builds the case on the server and commits it with the voice of the AI", async () => {
    const result = await runLevelFour();
    const journey = await levelFour.readJourneyV2.mock.results[0].value;
    expect(buildSaleSkeleton).toHaveBeenCalledWith({ seed: "opening-seed", levelId: 4, phase: "simulation", journey, tenantConfig: { ...demoTenantConfig, version: "v", offerConditions: undefined } });
    expect(withVoice).toHaveBeenCalledWith(saleSkeleton("B2B"), saleVoice);
    expect(committed().scenario).toMatchObject({ levelId: 4, icp: saleSkeleton("B2B").icp, sale: { objectionLine: saleVoice.objection } });
    expect(committed().scenario.sale).not.toHaveProperty("meeting");
    expect(committed().opening).toEqual({ text: saleVoice.opening, model: "primary" });
    expect(result.openingText).toBe(saleVoice.opening);
  });
  it("keeps the objection out of what the browser receives", async () => {
    expect(JSON.stringify(await runLevelFour())).not.toContain(saleVoice.objection);
  });
  it("asks the AI only for the voice, with the case, the market and the recent openings", async () => {
    await runLevelFour();
    expect(levelFour.generateSaleVoice).toHaveBeenCalledWith(expect.objectContaining({ skeleton: saleSkeleton("B2B"), market: demoTenantConfig.market, recentOpenings: ["Oi, abertura antiga"], sessionId }), { actor });
    for (const other of [levelFour.generateLevelOneOpening, levelFour.generateLeadCase, levelFour.generateNegotiationCase]) expect(other).not.toHaveBeenCalled();
  });
  it.each(["B2B", "B2C"] as const)("draws the lead from the segment of the case: %s", async (segment) => {
    levelFour = buildLevelFour(segment);
    await runLevelFour();
    const { scenario, persona } = committed();
    expect(scenario.segment).toBe(segment);
    expect(LEVEL_ONE_CONSUMER_ROLES.map((role) => role.title).includes(persona.persona.role)).toBe(segment === "B2C");
  });
  it("opens the same case in the written voice of the lead when every model fails", async () => {
    levelFour.generateSaleVoice.mockRejectedValue(new Error("Lead AI unavailable"));
    await runLevelFour();
    const { persona, opening } = committed();
    const expected = reserveSaleVoice(saleSkeleton("B2B"), persona.persona.disc, demoTenantConfig.market, ["Oi, abertura antiga"]);
    expect(withVoice).toHaveBeenCalledWith(saleSkeleton("B2B"), expected);
    expect(opening).toEqual({ text: expected.opening, model: "template" });
  });
  it("tells the seller about the monthly limit instead of opening a conversation that cannot go on", async () => {
    levelFour.generateSaleVoice.mockRejectedValue(new AiUsageError("ai-limit-reached"));
    await expect(runLevelFour()).rejects.toMatchObject({ code: "ai-limit-reached" });
    expect(levelFour.commitSimulationOpening).not.toHaveBeenCalled();
  });
});

describe("level five opening orchestration", () => {
  const startedAt = "2026-12-31T15:00:00Z";
  async function open(generateSaleVoice = vi.fn().mockResolvedValue({ voice: saleVoice, usage, model: "primary" })) {
    const levelFive = { ...buildLevelFour(), generateSaleVoice };
    const { context } = await levelFive.prepareSimulationOpening();
    levelFive.prepareSimulationOpening.mockResolvedValue({ kind: "pending", attempt: buildAttempt({ levelId: 5, serverNow: startedAt }), context: { scenarioSnapshot: { ...context.scenarioSnapshot, levelId: 5 } } });
    const result = await openSimulationConversation({ actor, sessionId }, {}, levelFive as unknown as SimulationOpeningDependencies);
    return { result, ...levelFive.commitSimulationOpening.mock.calls[0][1] };
  }
  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => undefined); vi.mocked(buildSaleSkeleton).mockClear(); });
  afterEach(() => { vi.restoreAllMocks(); vi.mocked(withVoice).mockClear(); });

  it("opens the case of a sale, with the times of the closer from the day the attempt starts, in the voice of the lead", async () => {
    const { result, scenario, persona, opening } = await open();
    expect(buildSaleSkeleton).toHaveBeenCalledWith(expect.objectContaining({ seed: "opening-seed", levelId: 5 }));
    expect(scenario).toMatchObject({ levelId: 5, icp: saleSkeleton("B2B").icp, sale: { objectionLine: saleVoice.objection, meeting: meetingSlots("opening-seed", startedAt, persona.persona.disc) } });
    expect(opening).toEqual({ text: saleVoice.opening, model: "primary" });
    expect(persona.persona.mood).toBe(PERSONAS[4].defaultMood);
    expect(JSON.stringify(result)).not.toContain(scenario.sale.meeting.availability);
  });
  it("has the same times when every model fails", async () => {
    const { scenario, opening } = await open(vi.fn().mockRejectedValue(new Error("Lead AI unavailable")));
    expect(opening.model).toBe("template");
    expect(scenario.sale.meeting.slots).toHaveLength(4);
  });
});

// The database allows one open AI call per user: the warmup may still be generating when the match starts.
describe("opening while another AI call is open", () => {
  type Deps = ReturnType<typeof buildLevelTwo> | ReturnType<typeof buildLevelThree>;
  const open = (current: Deps) => openSimulationConversation({ actor, sessionId }, {}, current as unknown as SimulationOpeningDependencies);
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, "error").mockImplementation(() => undefined); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it.each(["ai-operation-active", "ai-usage-pending"] as const)("asks again after %s and uses the case the AI writes", async (code) => {
    const levelTwo = buildLevelTwo();
    levelTwo.generateLeadCase.mockRejectedValueOnce(new AiUsageError(code));
    const levelThree = buildLevelThree();
    levelThree.generateNegotiationCase.mockRejectedValueOnce(new AiUsageError(code));
    const openings = Promise.all([open(levelTwo), open(levelThree)]);
    await vi.advanceTimersByTimeAsync(AI_BUSY_RETRY_MS);
    expect((await openings).map((result) => result.openingText)).toEqual([caseOpening, negotiationOpening]);
    expect(levelThree.generateNegotiationCase).toHaveBeenCalledTimes(2);
  });
  it("opens with the reserve only when the wait runs out", async () => {
    const levelThree = buildLevelThree();
    levelThree.generateNegotiationCase.mockRejectedValue(new AiUsageError("ai-operation-active"));
    const opening = open(levelThree);
    await vi.advanceTimersByTimeAsync(AI_BUSY_WAIT_LIMIT_MS - 1);
    expect(levelThree.commitSimulationOpening).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await opening;
    expect(levelThree.commitSimulationOpening.mock.calls[0][1].opening.model).toBe("template");
  });
  it("does not wait for its own call, left unsettled after a long try", async () => {
    const levelThree = buildLevelThree();
    levelThree.generateNegotiationCase.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, AI_BUSY_RETRY_MS));
      throw new AiUsageError("ai-usage-pending");
    });
    const opening = open(levelThree);
    await vi.advanceTimersByTimeAsync(AI_BUSY_RETRY_MS);
    await opening;
    expect(levelThree.generateNegotiationCase).toHaveBeenCalledTimes(1);
    expect(levelThree.commitSimulationOpening.mock.calls[0][1].opening.model).toBe("template");
  });
  it.each([new Error("Lead AI unavailable"), new AiUsageError("ai-usage-unavailable")])("does not wait after %s", async (error) => {
    const levelThree = buildLevelThree();
    levelThree.generateNegotiationCase.mockRejectedValue(error);
    await open(levelThree);
    expect(levelThree.generateNegotiationCase).toHaveBeenCalledTimes(1);
    expect(levelThree.commitSimulationOpening.mock.calls[0][1].opening.model).toBe("template");
  });
});
