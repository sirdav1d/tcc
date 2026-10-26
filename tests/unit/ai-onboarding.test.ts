import "./support/ai-quota-mocks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tenantConfigPayload } from "./support/tenant-config";
import { TENANT_CONFIG_MAX_MESSAGE_LENGTH } from "@/constants/tenant-config";
import { buildTenantConfigConversationInstructions } from "@/helpers/ai/onboarding-prompt";
import { tenantConfigExtractionSchema } from "@/lib/validation/onboarding";

const { salesFramework: _framework, ...draft } = tenantConfigPayload;
void _framework;
const messages = [{ role: "user" as const, content: "Vendemos software para transportadoras." }];
const turn = {
  draft: { ...draft, averageTicket: null },
  deferredFields: [],
  reply: "Posso esclarecer essa dúvida antes de avançarmos?",
};

afterEach(() => {
  vi.doUnmock("ai");
  vi.doUnmock("@/lib/ai/model");
  vi.resetModules();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function mockAi(results: Array<unknown | Error> = [], candidates = ["openrouter/test"]) {
  const generateText = vi.fn(async () => {
    const result = results.shift();
    if (result instanceof Error) throw result;
    return { output: result, usage: { inputTokens: 120, outputTokens: 80 } };
  });
  vi.doMock("ai", async (importOriginal) => ({
    ...await importOriginal<typeof import("ai")>(), generateText,
  }));
  vi.doMock("@/lib/ai/model", () => ({
    getLiveAiModels: () => candidates.map((name) => ({ name, model: name })),
  }));
  return generateText;
}

describe("configuration conversation AI", () => {
  it("requires a bounded reply with no more than one question", () => {
    expect(tenantConfigExtractionSchema.safeParse(turn).success).toBe(true);
    expect(tenantConfigExtractionSchema.safeParse({ ...turn, reply: undefined }).success).toBe(false);
    expect(tenantConfigExtractionSchema.safeParse({ ...turn, reply: "Uma dúvida? E outra?" }).success).toBe(false);
    expect(tenantConfigExtractionSchema.safeParse({ ...turn, reply: "x".repeat(TENANT_CONFIG_MAX_MESSAGE_LENGTH + 1) }).success).toBe(false);
  });

  it("requires icpCriteria in the extraction, allowing null, and instructs the model about it", () => {
    const { icpCriteria: _icp, ...withoutIcp } = turn.draft;
    void _icp;
    expect(tenantConfigExtractionSchema.safeParse({ ...turn, draft: withoutIcp }).success).toBe(false);
    expect(tenantConfigExtractionSchema.safeParse({ ...turn, draft: { ...turn.draft, icpCriteria: null } }).success).toBe(true);
    expect(buildTenantConfigConversationInstructions()).toContain("icpCriteria");
  });

  it("returns the validated generated reply without replacing a doubt with a fixed server question", async () => {
    const { generate, result } = await runOnboardingTurn([turn]);
    expect(result).toMatchObject({ ok: true, draft: turn.draft, reply: turn.reply });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.usage).toHaveLength(1);
  });

  it.each(["disabled", "missing-credentials"])("does not fabricate a configuration when %s", async (mode) => {
    vi.stubEnv("AI_LIVE_MODE", mode === "disabled" ? "false" : "true");
    const generate = mockAi([], mode === "disabled" ? ["openrouter/test"] : []);
    const { generateTenantConfigTurn } = await import("@/lib/ai/onboarding");
    const result = await generateTenantConfigTurn({ baseline: draft, messages });
    expect(result).toMatchObject({ ok: false, usage: [] });
    expect(result).not.toHaveProperty("draft");
    expect(generate).not.toHaveBeenCalled();
  });

  it("preserves unknown fields and returns a validated conversational draft without a methodology choice", async () => {
    const { generate, result } = await runOnboardingTurn([turn]);
    expect(result).toMatchObject({ ok: true, draft: turn.draft, reply: expect.any(String) });
    expect(result).toHaveProperty("deferredFields", []);
    expect(result).not.toHaveProperty("draft.salesFramework");
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({
      prompt: JSON.stringify({ baseline: draft, messages }), system: expect.any(String),
      maxRetries: 0, abortSignal: expect.any(AbortSignal),
    }));
    expect(result.usage).toEqual([expect.objectContaining({ model: "openrouter/test", promptTokens: 120, completionTokens: 80 })]);
  });

  it("tries the existing next provider after invalid output without leaking raw provider errors", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const generate = mockAi([{ ...turn, draft: { ...draft, salesFramework: "SPIN" } }, turn], ["provider/one", "provider/two"]);
    const { generateTenantConfigTurn } = await import("@/lib/ai/onboarding");
    expect(await generateTenantConfigTurn({ baseline: draft, messages })).toMatchObject({ ok: true, draft: turn.draft });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("stops on unknown usage without substituting a profile or invoking fallback", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const generate = mockAi([new Error("secret-key-and-company-data"), { ...turn, deferredFields: ["unknown-field"] }], ["provider/one", "provider/two"]);
    const { generateTenantConfigTurn } = await import("@/lib/ai/onboarding");
    await expect(generateTenantConfigTurn({ baseline: draft, messages })).rejects.toMatchObject({ code: "ai-usage-pending" });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(errorLog).not.toHaveBeenCalled();
  });
});

async function runOnboardingTurn(results: Array<unknown | Error>) {
  vi.stubEnv("AI_LIVE_MODE", "true");
  const generate = mockAi(results);
  const { generateTenantConfigTurn } = await import("@/lib/ai/onboarding");
  const result = await generateTenantConfigTurn({ baseline: draft, messages });

  return { generate, result };
}
