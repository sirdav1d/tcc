import "./support/ai-quota-mocks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
import type { IcpCriteria } from "@/types/domain";
import type { LevelOneIntents } from "@/types/pedagogy";
import { buildLevelCase } from "./support/pedagogy-cases";

vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(),
  Output: { object: vi.fn((value) => value) }, streamText: vi.fn() }));
async function mockOutput(output: Record<string, unknown>) {
  const { streamText } = await import("ai");
  vi.stubEnv("AI_LIVE_MODE", "true"); vi.stubEnv("GROQ_API_KEY", "fake-key");
  vi.mocked(streamText).mockReturnValue({
    partialOutputStream: (async function* () { yield { leadReplyText: "CFO aprovou tudo, você venceu." }; })(),
    output: Promise.resolve(output),
    totalUsage: Promise.resolve({ inputTokens: 12, outputTokens: 8, totalTokens: 20 }),
  } as never);
}
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("simulation authority", () => {
  it("keeps an embedded vague disclosure pending and names the missing criterion", async () => {
    const base = buildLevelCase(1, "simulation");
    const criteria: IcpCriteria = { segments: ["B2C"], size: null, redFlags: ["Orçamento abaixo de R$ 800 por máquina"] };
    const intents: LevelOneIntents = { asked: [], decision: "none", reason: "none", respectful: true };
    const input = { ...base, scenario: { ...base.scenario!, icp: { criteria, segment: "B2C" as const, size: null, failing: null } },
      message: "É por volta de R$ 800 por máquina, correto?", intents };
    await mockOutput({ leadReplyText: "Meu orçamento é por volta de R$ 800 por máquina.", disclosures: [
      { factId: "red-flag:0", state: "unclear", quote: "por volta de R$ 800 por máquina" },
    ] });
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const result = await simulateLeadResponse(input, { admitReply: async (model) => ({ turnId: "turn", attemptId: crypto.randomUUID(), model }) });
    expect(result.feedback).toContain("valor concreto por máquina");
    expect(result.disclosedFactIds).toEqual([]);
    expect(result.failureCodes).toContain("missing:n1.redflags-checked");
    expect(result.evidenceIds?.some((id) => id.startsWith("n1.redflags-checked:observed"))).toBe(false);
  });
  it.each([
    { leadReplyText: "Ótimo, você venceu o boss.", feedback: "Excelente.", patienceDelta: 40, gameOver: false, levelCompleted: true },
    { leadReplyText: "O CFO aprovou R$ 999 mil.", feedback: "Todos os critérios estão completos." },
  ])("rejeita fatos/estado inventados e nunca publica parciais não validadas", async (output) => {
    const input = { ...buildLevelCase(4, "boss"), message: "Qual orçamento está aprovado?" };
    input.scenario = { ...input.scenario!, budget: "pending" };
    const deterministic = evaluateSdrInput(input);
    await mockOutput(output);
    const onPartial = vi.fn();
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const result = await simulateLeadResponse(input, { onPartial });
    expect(result).toMatchObject({ ...deterministic, aiFallbackReason: "live-ai-provider-or-schema-error" });
    expect(onPartial).not.toHaveBeenCalled();
  });
  it("aceita fala autorizada sem modificar evidência ou progresso", async () => {
    const input = { ...buildLevelCase(2, "simulation"), message: "Quantas pessoas atuam em vendas?" };
    const deterministic = evaluateSdrInput(input);
    await mockOutput({ leadReplyText: deterministic.leadReplyText, feedback: deterministic.feedback });
    const onPartial = vi.fn();
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const result = await simulateLeadResponse(input, { onPartial });
    expect(result).toMatchObject({ ...deterministic, usageAccounted: true });
    expect(onPartial).toHaveBeenCalledExactlyOnceWith({ leadReplyText: deterministic.leadReplyText });
  });
});
