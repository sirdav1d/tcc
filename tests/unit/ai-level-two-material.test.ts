import "./support/ai-quota-mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { companyMaterial } from "./support/level-two-material";

const { generate, models } = vi.hoisted(() => ({ generate: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models }));

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  generate.mockReset();
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
  generate.mockResolvedValue({ output: companyMaterial, usage: { inputTokens: 300, outputTokens: 200 } });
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
    generate.mockResolvedValueOnce({ output: { situations: { ...companyMaterial.situations, request: { ...companyMaterial.situations.request, leadQuote: "" } } }, usage: { inputTokens: 100, outputTokens: 50 } });
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    expect(await generateLevelTwoMaterial(demoTenantConfig)).toEqual({ ok: true, content: companyMaterial });
    expect(generate.mock.calls.map(([request]) => request.model)).toEqual(["primary", "fallback"]);
  });

  it("reports failure without the provider detail when every provider fails", async () => {
    generate.mockRejectedValue(new Error("private provider detail"));
    const { generateLevelTwoMaterial } = await import("@/lib/ai/level-two-material");
    const result = await generateLevelTwoMaterial(demoTenantConfig);
    expect(result).toEqual({ ok: false });
    expect(JSON.stringify(result)).not.toContain("private provider detail");
    expect(generate).toHaveBeenCalledTimes(2);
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
