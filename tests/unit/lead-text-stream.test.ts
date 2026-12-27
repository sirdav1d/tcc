import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { streamFirstLeadReply, streamLeadText } from "@/lib/ai/lead-conversation";
import { getLiveAiModels } from "@/lib/ai/model";
import { buildSdrActor } from "./support/actors";
import { buildPersonaContext } from "./support/simulation";

const { rpc, streamText } = vi.hoisted(() => ({ rpc: vi.fn(), streamText: vi.fn() }));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
vi.mock("ai", async (original) => ({ ...await original<typeof import("ai")>(), streamText }));
beforeEach(() => { rpc.mockResolvedValue({ data: { admitted: true }, error: null }); vi.stubEnv("GROQ_API_KEY", "synthetic"); });
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllEnvs(); });

it.each(["iterator", "callback"])("preserves first text TTFB when %s fails after text and settles known usage", async (failure) => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(100);
  const error = new Error("interrupted stream");
  async function* partials() {
    clock.mockReturnValue(137);
    yield { leadReplyText: "Primeira resposta" };
    if (failure === "iterator") throw error;
  }
  streamText.mockReturnValue({ partialOutputStream: partials(), output: Promise.resolve({ leadReplyText: "Primeira resposta" }), totalUsage: Promise.resolve({ inputTokens: 11, outputTokens: 7 }) });
  const candidate = getLiveAiModels()[0];
  const attemptId = crypto.randomUUID();
  await expect(streamLeadText(candidate, z.object({ leadReplyText: z.string() }), {
    actor: buildSdrActor(), sessionId: crypto.randomUUID(), preadmitted: { attemptId, turnId: crypto.randomUUID(), model: candidate.name }, system: "Responda.", prompt: "Oi",
    onPartial: () => { if (failure === "callback") throw error; },
  })).rejects.toBe(error);
  expect(rpc.mock.calls).toEqual([["settle_ai_attempt", expect.objectContaining({ p_attempt_id: attemptId, p_prompt_tokens: 11, p_completion_tokens: 7, p_ttfb_ms: 37 })]]);
});

const reply = z.object({ leadReplyText: z.string() });
const firstReply = (abortSignal?: AbortSignal) => streamFirstLeadReply(reply, crypto.randomUUID(), {
  actor: buildSdrActor(), personaContext: buildPersonaContext("stream"), revealedFactIds: [], abortSignal,
  admitReply: async (model) => ({ attemptId: crypto.randomUUID(), turnId: crypto.randomUUID(), model }),
}, { system: "Responda.", prompt: "Oi" }, (result) => result);

it("logs a failed model without the prompt or the invalid output", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  streamText
    .mockReturnValueOnce({ partialOutputStream: (async function* () {})(), totalUsage: Promise.resolve({ inputTokens: 11, outputTokens: 7 }),
      output: Promise.reject(Object.assign(new Error("schema validation failed"), { prompt: "SECRET_SYSTEM_PROMPT", output: { leadReplyText: "raw invalid output" } })) })
    .mockReturnValueOnce({ partialOutputStream: (async function* () {})(), totalUsage: Promise.resolve({ inputTokens: 11, outputTokens: 7 }), output: Promise.resolve({ leadReplyText: "Pode." }) });
  await expect(firstReply()).resolves.toMatchObject({ leadReplyText: "Pode." });
  expect(consoleError).toHaveBeenCalledWith(expect.any(String), { model: getLiveAiModels()[0].name, errorName: "Error" });
  expect(JSON.stringify(consoleError.mock.calls)).not.toMatch(/SECRET_SYSTEM_PROMPT|raw invalid output|schema validation/);
});

it("propagates pending usage after a cancellation instead of trying the next model", async () => {
  const controller = new AbortController();
  const abortError = new DOMException("cancelled", "AbortError");
  streamText.mockReturnValueOnce({
    partialOutputStream: (async function* () { controller.abort(abortError); throw abortError; })(),
    output: Promise.resolve({ leadReplyText: "unused" }), totalUsage: Promise.resolve({}),
  });
  await expect(firstReply(controller.signal)).rejects.toMatchObject({ code: "ai-usage-pending" });
  expect(streamText).toHaveBeenCalledOnce();
});
