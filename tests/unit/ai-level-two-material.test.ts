import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { companyMaterial } from "./support/level-two-material";

const { generate, models, judges } = vi.hoisted(() => ({ generate: vi.fn(), models: vi.fn(), judges: vi.fn() }));
const GOOD = { answers: true, sensible: true, solves: true, invents: true };
let written: unknown[];
let verdict: unknown;
const writers = () => generate.mock.calls.map(([request]) => request.model).filter((model) => model !== "judge");
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models, getJudgeAiModels: judges, getAiMaxOutputTokens: () => 900 }));

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  generate.mockReset();
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
  judges.mockReturnValue([{ name: "judge", model: "judge" }]);
  written = [];
  verdict = GOOD;
  generate.mockImplementation(async ({ model }: { model: string }) => ({ output: model === "judge" ? verdict : written.shift() ?? companyMaterial, usage: { inputTokens: 300, outputTokens: 200 } }));
});
afterEach(() => vi.unstubAllEnvs());

describe("level two company material generation", () => {
  it("sends only the commercial context and returns the validated material", async () => {
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: true, content: companyMaterial });
    const request = generate.mock.calls[0][0];
    const context = JSON.parse(request.prompt);
    expect(context.market).toBe(demoTenantConfig.market);
    expect(context.productPainPoints).toEqual(demoTenantConfig.productPainPoints);
    expect(context).not.toHaveProperty("tenantId");
    expect(context).not.toHaveProperty("averageTicket");
    expect(request.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("rejects malformed output and tries the next configured provider", async () => {
    const broken = { ...companyMaterial, story: "" };
    written = [broken, broken];
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: true, content: companyMaterial });
    expect(writers()).toEqual(["primary", "primary", "fallback"]);
  });

  it.each([
    ["does not follow the last question", { answers: false }], ["asks something no seller would", { sensible: false }],
    ["concludes something that solves nothing", { solves: false }], ["has two right answers", { invents: false }],
  ])("is written again when the second reading says that it %s", async (_, over) => {
    verdict = { ...GOOD, ...over };
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: false });
    expect(writers()).toHaveLength(3);
  });

  it("refuses a conversation copied from the example of the instructions, unless it is the market of the company", async () => {
    const { situations } = companyMaterial;
    written = [{ ...companyMaterial, situations: { ...situations, request: { ...situations.request, leadQuote: "Oi! Vocês vendem torneira?" } } }];
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: true, content: companyMaterial });
    expect(writers()).toHaveLength(2);
    written = [{ ...companyMaterial, situations: { ...situations, request: { ...situations.request, leadQuote: "Oi! Vocês vendem torneira?" } } }];
    expect(await generateLevelTwoMaterial({ ...demoTenantConfig, market: "Torneiras e metais" })).toMatchObject({ ok: true, content: { situations: { request: { leadQuote: "Oi! Vocês vendem torneira?" } } } });
  });

  it("reports failure without the provider detail when every provider fails", async () => {
    generate.mockRejectedValue(new Error("private provider detail"));
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    const result = await generateLevelTwoMaterial(demoTenantConfig);
    expect(result).toEqual({ ok: false });
    expect(JSON.stringify(result)).not.toContain("private provider detail");
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it("does not call a provider with incomplete company data", async () => {
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelTwoMaterial({ ...demoTenantConfig, market: " " })).toEqual({ ok: false });
    expect(generate).not.toHaveBeenCalled();
  });

  it("does not call a provider while live AI is disabled or no model is configured", async () => {
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    vi.stubEnv("AI_LIVE_MODE", "false");
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: false });
    vi.stubEnv("AI_LIVE_MODE", "true");
    models.mockReturnValue([]);
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: false });
    expect(generate).not.toHaveBeenCalled();
  });
});
