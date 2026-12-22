import "./support/ai-quota-mocks";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { demoTenantConfig } from "@/constants/demo";
import { LEVEL_ZERO_CASE_MAX_CHARACTERS } from "@/constants/level-zero-ai";
import { logisticsExample } from "./support/level-zero-examples";

const { generate, models } = vi.hoisted(() => ({ generate: vi.fn(), models: vi.fn() }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), generateText: generate }));
vi.mock("@/lib/ai/model", () => ({ getLiveAiModels: models }));

beforeEach(() => {
  vi.stubEnv("AI_LIVE_MODE", "true");
  generate.mockReset();
  models.mockReturnValue([{ name: "primary", model: "primary" }, { name: "fallback", model: "fallback" }]);
  generate.mockResolvedValue({ output: logisticsExample, usage: { inputTokens: 120, outputTokens: 80 } });
});
afterEach(() => vi.unstubAllEnvs());

describe("company-context example generation", () => {
  it("uses only the commercial context and returns validated data", async () => {
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    const result = await generateLevelZeroExamples(demoTenantConfig);
    expect(result).toMatchObject({ ok: true, example: logisticsExample });
    expect(result.usage).toEqual([expect.objectContaining({ model: "primary", promptTokens: 120, completionTokens: 80, durationMs: expect.any(Number) })]);
    const request = generate.mock.calls[0][0];
    const context = JSON.parse(request.prompt);
    expect(context.market).toBe(demoTenantConfig.market);
    expect(context.productPainPoints).toEqual(demoTenantConfig.productPainPoints);
    expect(context).not.toHaveProperty("tenantId");
    expect(context).not.toHaveProperty("averageTicket");
    expect(request.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("rejects malformed model output and tries the next configured provider", async () => {
    generate.mockResolvedValueOnce({ output: { ...logisticsExample, pain: "" }, usage: { inputTokens: 100, outputTokens: 50 } });
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    expect(await generateLevelZeroExamples(demoTenantConfig)).toMatchObject({ ok: true, example: logisticsExample });
    expect(generate.mock.calls.map(([request]) => request.model)).toEqual(["primary", "fallback"]);
  });

  it("does not fabricate a replacement after all providers fail", async () => {
    generate.mockRejectedValue(new Error("private provider detail"));
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    // Each failure reported no usage, so it settles as zero and the next model is tried.
    expect(await generateLevelZeroExamples(demoTenantConfig)).toMatchObject({ ok: false, code: "unavailable" });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("rejects verbose cases and falls back instead of clipping their facts", async () => {
    generate.mockResolvedValueOnce({ output: { ...logisticsExample, pain: "a".repeat(LEVEL_ZERO_CASE_MAX_CHARACTERS.pain + 1) }, usage: { inputTokens: 100, outputTokens: 50 } });
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    expect(await generateLevelZeroExamples(demoTenantConfig)).toMatchObject({ ok: true, example: logisticsExample });
    expect(generate.mock.calls.map(([request]) => request.model)).toEqual(["primary", "fallback"]);
  });

  it("rejects attempts to supply unsupported teaching claims or answers outside the case contract", async () => {
    generate.mockResolvedValueOnce({ output: { ...logisticsExample, discExamples: {
      D: "Descreva o impacto primeiro.", I: "Pergunte sobre a operação.",
      S: "Prometa uma transição tranquila.", C: "Prometa redução de 20%.",
    } }, usage: { inputTokens: 100, outputTokens: 50 } });
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    expect(await generateLevelZeroExamples(demoTenantConfig)).toMatchObject({ ok: true, example: logisticsExample });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("does not send incomplete company data to the provider", async () => {
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    expect(await generateLevelZeroExamples({ ...demoTenantConfig, market: " " })).toMatchObject({ ok: false, code: "missing-context" });
    expect(generate).not.toHaveBeenCalled();
  });

  it("recognizes the signup placeholder as missing business context", async () => {
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    const result = await generateLevelZeroExamples({
      ...demoTenantConfig,
      idealCustomerProfile: "Empresas B2B; complete o onboarding para personalizar o simulador.",
    });
    expect(result).toMatchObject({ ok: false, code: "missing-context" });
    expect(generate).not.toHaveBeenCalled();
  });

  it("returns unavailable when live AI is disabled or credentials are absent", async () => {
    const { generateLevelZeroExamples } = await import("@/lib/ai/level-zero-examples");
    vi.stubEnv("AI_LIVE_MODE", "false");
    expect(await generateLevelZeroExamples(demoTenantConfig)).toMatchObject({ ok: false, code: "unavailable" });
    vi.stubEnv("AI_LIVE_MODE", "true");
    models.mockReturnValue([]);
    expect(await generateLevelZeroExamples(demoTenantConfig)).toMatchObject({ ok: false, code: "unavailable" });
    expect(generate).not.toHaveBeenCalled();
  });
});
