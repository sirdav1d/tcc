import "./support/ai-quota-mocks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { evaluateSdrInput } from "@/helpers/game/pedagogy";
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
