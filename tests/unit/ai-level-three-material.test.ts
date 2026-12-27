import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { buildLevelThreeMaterialInstructions } from "@/helpers/ai/level-three-material-prompt";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { companyLevelThreeMaterial } from "./support/level-three-material";

const { generate, models, judges } = vi.hoisted(() => ({ generate: vi.fn(), models: vi.fn(), judges: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: judges, getAiMaxOutputTokens: () => 900 }));
// Keeps the real wrapper and records the activity it is called with.
vi.mock("@/lib/ai/guarded-attempt", async (original) => {
  const real = await original<typeof import("@/lib/ai/guarded-attempt")>();
  return { ...real, runGuardedAiAttempt: vi.fn(real.runGuardedAiAttempt) };
});

type Node = { properties?: Record<string, Node>; items?: unknown; required?: string[] };

type Solves = "fully" | "partly" | "no";
// What the second reading says of each condition; the first one is the one the right answer cites.
const checked = (first: Solves, second: Solves) => ({ need: "usar direito", conditions: [{ id: "c1", solves: first }, { id: "c2", solves: second }], sameAsObjection: false });
let written: unknown[];
let verdict: unknown;
const writers = () => generate.mock.calls.map(([request]) => request.model).filter((model) => model !== "judge");

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  generate.mockReset();
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
  judges.mockReturnValue([{ name: "judge", model: "judge" }]);
  written = [];
  verdict = checked("fully", "no");
  generate.mockImplementation(async ({ model }: { model: string }) => {
    const output = model === "judge" ? verdict : written.shift() ?? companyLevelThreeMaterial;
    if (output instanceof Error) throw output;
    return { output, usage: { inputTokens: 300, outputTokens: 200 } };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("level three company material generation", () => {
  it("sends the level three instructions and only the commercial context, and returns the validated material", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toEqual({ ok: true, content: companyLevelThreeMaterial });
    const request = generate.mock.calls[0][0];
    expect(request.system).toBe(buildLevelThreeMaterialInstructions());
    const context = JSON.parse(request.prompt);
    expect(context.market).toBe(demoTenantConfig.market);
    expect(context).not.toHaveProperty("tenantId");
    expect(request.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("asks the provider for a schema where the two conditions are one list of texts, not a tuple", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    await generateLevelThreeMaterial(demoTenantConfig);
    const { schema } = await generate.mock.calls[0][0].output.responseFormat as { schema: Node };
    const answer = schema.properties!.situations.properties!.answer;
    const conditions = answer.properties!.conditions;
    expect(conditions.items).toBeDefined();
    expect(Array.isArray(conditions.items)).toBe(false);
    expect(JSON.stringify(schema)).not.toContain("prefixItems");
  });

  it("never limits the length and the pattern of the same field, because a provider refuses the whole request", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    await generateLevelThreeMaterial(demoTenantConfig);
    const { schema } = await generate.mock.calls[0][0].output.responseFormat as { schema: Node };
    expect(JSON.stringify(schema)).toContain("minLength");
    expect(JSON.stringify(schema)).not.toContain('"pattern"');
  });
  it("runs every attempt under the level three activity of the usage ledger", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    await generateLevelThreeMaterial(demoTenantConfig);
    expect(runGuardedAiAttempt).toHaveBeenCalledWith(expect.objectContaining({ activity: "level-three-material" }), expect.any(Function));
  });

  it("rejects malformed output and tries the next configured provider", async () => {
    written = [{ ...companyLevelThreeMaterial, objection: "" }, new Error("down")];
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toEqual({ ok: true, content: companyLevelThreeMaterial });
    // The main model writes better than the ones behind it, so it gets a second try.
    expect(writers()).toEqual(["primary", "primary", "fallback"]);
  });

  it.each([["fully", "partly"], ["fully", "fully"], ["partly", "partly"], ["no", "fully"], ["no", "no"]] as const)("refuses a last situation where the right answer is %s and the other one %s, because the seller could be right and lose", async (first, second) => {
    verdict = checked(first, second);
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toEqual({ ok: false });
    expect(writers()).toHaveLength(3);
  });

  it("accepts a right answer that helps in part when the other one does not help at all, as the game does", async () => {
    verdict = checked("partly", "no");
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toMatchObject({ ok: true });
  });

  it("leaves the text to the best writer, because it is stored: without it, the seller gets the fixed text and the next visit tries again", async () => {
    models.mockReturnValue(["nvidia/nemotron-3.5-super-vl-120b-a12b", "cloudflare/zai-org/glm-4.7-flash", "openrouter/nvidia/nemotron-3.5-super-vl:free"].map((name) => ({ name, model: name })));
    written = [new Error("429"), new Error("429"), new Error("429")];
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toEqual({ ok: false });
    expect(writers()).toEqual(["nvidia/nemotron-3.5-super-vl-120b-a12b", "nvidia/nemotron-3.5-super-vl-120b-a12b", "openrouter/nvidia/nemotron-3.5-super-vl:free"]);
  });

  it("does not trust a material nobody could check", async () => {
    verdict = new Error("down");
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toEqual({ ok: false });
  });

  it("reports failure without the provider detail when every provider fails", async () => {
    generate.mockRejectedValue(new Error("private provider detail"));
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    const result = await generateLevelThreeMaterial(demoTenantConfig);
    expect(result).toEqual({ ok: false });
    expect(JSON.stringify(result)).not.toContain("private provider detail");
  });

  it("does not call a provider while live AI is disabled", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    vi.stubEnv("AI_LIVE_MODE", "false");
    expect(await generateLevelThreeMaterial(demoTenantConfig)).toEqual({ ok: false });
    expect(generate).not.toHaveBeenCalled();
  });

  const withConditions = (offerConditions: string[]) => ({ ...demoTenantConfig, offerConditions });

  it("sends the registered offer conditions to the AI when there are three", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    const config = withConditions(["Treinamento da equipe na primeira semana", "Parcelamento em até 12 vezes sem juros", "Garantia de 12 meses"]);
    expect(await generateLevelThreeMaterial(config)).toEqual({ ok: true, content: companyLevelThreeMaterial });
    expect(JSON.parse(generate.mock.calls[0][0].prompt).offerConditions).toEqual(config.offerConditions);
  });

  it("refuses a material whose conditions are not among the three registered ones", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(withConditions(["Treinamento da equipe na primeira semana", "Garantia de 12 meses", "Entrega em 48 horas"]))).toEqual({ ok: false });
  });

  it("accepts the registered conditions written with other capitalization or final period", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(withConditions(["treinamento da equipe na primeira semana.", "PARCELAMENTO EM ATÉ 12 VEZES SEM JUROS", "Garantia de 12 meses"]))).toMatchObject({ ok: true });
  });

  it("accepts any plausible condition while fewer than three are registered", async () => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(withConditions(["Garantia de 12 meses"]))).toMatchObject({ ok: true });
  });

  it.each([
    ["are all about paying", ["12x sem juros", "5% de desconto no Pix", "Entrada de 20% e o restante no boleto"]],
    ["are fewer than three without a dash", ["12x sem juros", "Garantia — 1 ano", "Entrega em 5 dias"]],
  ])("lets the AI write the conditions when the registered ones %s", async (_reason, offerConditions) => {
    const { generateLevelThreeMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelThreeMaterial(withConditions(offerConditions))).toEqual({ ok: true, content: companyLevelThreeMaterial });
    expect(JSON.parse(generate.mock.calls[0][0].prompt).offerConditions).toEqual([]);
  });

  it("keeps the registered offer conditions out of the level two context", async () => {
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    await generateLevelTwoMaterial(withConditions(["Treinamento da equipe na primeira semana", "Parcelamento em até 12 vezes sem juros", "Garantia de 12 meses"]));
    expect(JSON.parse(generate.mock.calls[0][0].prompt)).not.toHaveProperty("offerConditions");
  });
});
