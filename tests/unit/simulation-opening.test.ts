import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openSimulationConversation, type SimulationOpeningDependencies } from "@/actions/simulation-opening";
import { demoTenantConfig } from "@/constants/demo";
import { LEVEL_ONE_CONSUMER_ROLES } from "@/constants/personas";
import { buildLeadIdentity } from "@/helpers/game/personas";
import { buildLevelOneOpeningFallback } from "@/helpers/ai/level-one-prompts";
import { AiUsageError } from "@/lib/ai/usage-error";
import { SimulationStateConflict } from "@/lib/supabase/simulation-store";
import { buildSdrActor } from "./support/actors";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";
import { leadCase, caseOpening } from "./support/lead-case";
import type { TenantConfig } from "@/types/domain";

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
  it("rejects without committing when the AI fails, with no template fallback", async () => {
    levelTwo.generateLeadCase.mockRejectedValue(new Error("Level two AI unavailable"));
    await expect(runLevelTwo()).rejects.toThrow("Level two AI unavailable");
    expect(levelTwo.commitSimulationOpening).not.toHaveBeenCalled();
  });
});
