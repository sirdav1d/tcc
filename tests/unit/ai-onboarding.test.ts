import "./support/ai-quota-mocks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tenantConfigPayload } from "./support/tenant-config";
import { MAX_OFFER_CONDITIONS, TENANT_CONFIG_FIELD_LABELS, TENANT_CONFIG_MAX_MESSAGE_LENGTH, TENANT_CONFIG_REVIEW_MESSAGE } from "@/constants/tenant-config";
import { buildTenantConfigConversationInstructions } from "@/helpers/ai/onboarding-prompt";
import { tenantConfigExtractionSchema } from "@/lib/validation/onboarding";
import type { TenantConfigDraft } from "@/types/tenant-config";

const { salesFramework: _framework, ...payload } = tenantConfigPayload;
void _framework;
const draft: TenantConfigDraft = { ...payload, offerConditions: null };
const conditions = ["Garantia de 1 ano", "Parcelamento em 12x sem juros", "Entrega em até 5 dias úteis"];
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

  it("tells the model about the optional offer conditions", () => {
    expect(buildTenantConfigConversationInstructions()).toContain("offerConditions");
  });

  it("returns the validated generated reply without replacing a doubt with a fixed server question", async () => {
    const { generate, result } = await runOnboardingTurn([turn]);
    expect(result).toMatchObject({ ok: true, draft: turn.draft, reply: turn.reply });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.usage).toHaveLength(1);
  });

  it("shows why an edit of a complete context changed nothing instead of asking to save", async () => {
    const reply = "O resumo não guarda as condições de pagamento.";
    const { result } = await runOnboardingTurn([{ ...turn, draft, reply }]);
    expect(result).toMatchObject({ ok: true, draft, reply });
  });

  it("names only the fields that an edit of a complete context changed", async () => {
    const { result } = await runOnboardingTurn([{ ...turn, draft: { ...draft, averageTicket: 12000 }, reply: "As condições foram registradas." }]);
    const reply = result.ok ? result.reply : "";
    expect(Object.entries(TENANT_CONFIG_FIELD_LABELS).filter(([, label]) => reply.includes(label)).map(([field]) => field)).toEqual(["averageTicket"]);
    expect(reply).not.toContain("As condições foram registradas.");
  });

  it("keeps the conditions that fit, once each, and names the one that does not", async () => {
    const long = `Garantia de 12 meses ${"contra defeitos ".repeat(8)}`.trim();
    const { result } = await runOnboardingTurn([{ ...turn, draft: { ...draft, offerConditions: ["12x sem juros", long, "12x sem juros", "Entrega em 5 dias"] } }]);
    expect(result).toMatchObject({ ok: true, draft: { offerConditions: ["12x sem juros", "Entrega em 5 dias"] }, reply: expect.stringContaining(long) });
  });
  it("keeps the first conditions when there are more than fit", async () => {
    const many = Array.from({ length: MAX_OFFER_CONDITIONS + 1 }, (_, index) => `Condição ${index + 1}`);
    const { result } = await runOnboardingTurn([{ ...turn, draft: { ...draft, offerConditions: many } }]);
    expect(result).toMatchObject({ ok: true, draft: { offerConditions: many.slice(0, MAX_OFFER_CONDITIONS) }, reply: expect.stringContaining(many.at(-1)!) });
  });
  it("treats an empty list of conditions as not answered", async () => {
    const { result } = await runOnboardingTurn([{ ...turn, draft: { ...draft, offerConditions: [] } }]);
    expect(result).toMatchObject({ ok: true, draft: { offerConditions: null } });
  });

  it("asks for the review when the conversation completes the context with the conditions", async () => {
    const { result } = await runOnboardingTurn([{ ...turn, draft: { ...draft, offerConditions: conditions } }], { ...draft, averageTicket: null });
    expect(result).toMatchObject({ ok: true, reply: TENANT_CONFIG_REVIEW_MESSAGE });
  });

  it("keeps the AI question when the conversation completes the context and the conditions are still unanswered", async () => {
    const { result } = await runOnboardingTurn([{ ...turn, draft }], { ...draft, averageTicket: null });
    expect(result).toMatchObject({ ok: true, reply: turn.reply });
  });

  it("reads a condition skipped in an earlier turn as already known", async () => {
    const { result } = await runOnboardingTurn([{ ...turn, draft, deferredFields: ["offerConditions"] }], draft, ["offerConditions"]);
    expect(result).toMatchObject({ ok: true, reply: turn.reply });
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

  it("tries the next model after a failure without usage and still refuses an invalid profile", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const generate = mockAi([new Error("secret-key-and-company-data"), { ...turn, deferredFields: ["unknown-field"] }], ["provider/one", "provider/two"]);
    const { generateTenantConfigTurn } = await import("@/lib/ai/onboarding");
    expect(await generateTenantConfigTurn({ baseline: draft, messages })).toMatchObject({ ok: false });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(errorLog).not.toHaveBeenCalled();
  });
});

async function runOnboardingTurn(
  results: Array<unknown | Error>,
  baseline: TenantConfigDraft = draft,
  baselineDeferredFields?: Array<keyof TenantConfigDraft>,
) {
  vi.stubEnv("AI_LIVE_MODE", "true");
  const generate = mockAi(results);
  const { generateTenantConfigTurn } = await import("@/lib/ai/onboarding");
  const result = await generateTenantConfigTurn({ baseline, baselineDeferredFields, messages });

  return { generate, result };
}
