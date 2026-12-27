import "./support/ai-quota-mocks";
import { generateText } from "ai";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_MAIN_MODEL_TIMEOUT_MS, AI_MODEL_PAUSE_MS } from "@/constants/ai";
import { demoTenantConfig } from "@/constants/demo";
import { buildAdminActor } from "./support/actors";
import { buildJourney, buildPersonaContext } from "./support/simulation";

const SUPER = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const QWEN = "nvidia/qwen/qwen4-35b-a3b";
const SUPER_FREE = "openrouter/nvidia/nemotron-3.5-super-vl:free";
const GROQ_QWEN = "groq/qwen/qwen3.8-27b";
const GROQ_SMALL = "groq/openai/gpt-oss-20b";
const GROQ_LARGE = "groq/openai/gpt-oss-120b";
const answer = { ok: true };

type FetchStub = (url: string, init: RequestInit) => Promise<Response>;
function completion() {
  return Response.json({ id: "routing", created: 0, model: "test", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(answer) } }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
}
const spoken = { leadReplyText: "Pode perguntar." };
function streamedEvents(events: object[], signal?: AbortSignal | null) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (line: string) => controller.enqueue(new TextEncoder().encode(`data: ${line}\n\n`));
      for (const event of events) write(JSON.stringify({ id: "routing", created: 0, model: "test", choices: [], ...event }));
      // With a signal the stream stalls here, like a model that stops in the middle of the reply.
      if (signal) signal.addEventListener("abort", () => controller.error(signal.reason));
      else { write("[DONE]"); controller.close(); }
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}
const chunk = (content: string, finish: string | null = null) => ({ choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: finish }] });
const refusal = (status: number, headers?: HeadersInit) => Response.json({ status, title: "refused" }, { status, headers });

// The pauses live in the module, so each test loads a fresh copy of it.
async function load() {
  const { getLiveAiModels, getPrimaryAiModelName } = await import("@/lib/ai/model");
  const { classifyMessage, streamFirstLeadReply } = await import("@/lib/ai/lead-conversation");
  const order = () => getLiveAiModels().map(({ name }) => name);
  const call = (name: string) => generateText({ model: getLiveAiModels().find((model) => model.name === name)!.model, prompt: "Oi", maxRetries: 0 });
  const classify = (preadmitted: string) => classifyMessage({ schema: z.object({ ok: z.boolean() }), system: "Classifique.", prompt: "Oi", sessionId: crypto.randomUUID() },
    { actor: buildAdminActor(), preadmitted: admission(preadmitted), admitFallback: async (model) => admission(model) });
  const reply = () => streamFirstLeadReply(z.object({ leadReplyText: z.string() }), crypto.randomUUID(),
    { actor: buildAdminActor(), personaContext: buildPersonaContext("routing"), revealedFactIds: [], admitReply: async (model) => admission(model) }, { system: "Responda.", prompt: "Oi" }, (result) => result);
  return { order, call, classify, reply, primary: getPrimaryAiModelName };
}
const admission = (model: string) => ({ turnId: "turn", attemptId: crypto.randomUUID(), model });
const stubFetch = (stub: FetchStub) => { const fetch = vi.fn(stub); vi.stubGlobal("fetch", fetch); return fetch; };
const modelOf = (init: RequestInit) => JSON.parse(init.body as string).model as string;

// Only the main model is cut short: the others keep the longer limit, because there may be none behind them.
function shortenResponseTimeout() {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => timeout(ms === AI_MAIN_MODEL_TIMEOUT_MS ? 20 : ms));
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
  vi.stubEnv("GROQ_API_KEY", "groq-test-key");
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("NVIDIA_MODEL", undefined);
  vi.stubEnv("GROQ_MODEL", undefined);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("automatic model routing", () => {
  it("tries another provider before the second model of the one that refused", async () => {
    const { order } = await load();
    expect(order()).toEqual([SUPER, GROQ_QWEN, GROQ_SMALL, GROQ_LARGE, QWEN]);
  });

  it("sends a model that ran out of capacity to the end of the line and brings it back after the pause", async () => {
    const { order, call, primary } = await load();
    stubFetch(async () => refusal(429));
    await expect(call(SUPER)).rejects.toThrow();
    expect(order()).toEqual([GROQ_QWEN, GROQ_SMALL, GROQ_LARGE, QWEN, SUPER]);
    expect(primary()).toBe(GROQ_QWEN);
    vi.setSystemTime(Date.now() + AI_MODEL_PAUSE_MS);
    expect(order()[0]).toBe(SUPER);
  });

  it("waits as long as the provider asks", async () => {
    const { order, call } = await load();
    stubFetch(async () => refusal(429, { "retry-after": "864" }));
    await expect(call(GROQ_SMALL)).rejects.toThrow();
    vi.setSystemTime(Date.now() + 863_000);
    expect(order().at(-1)).toBe(GROQ_SMALL);
    vi.setSystemTime(Date.now() + 1_000);
    expect(order()).toEqual([SUPER, GROQ_QWEN, GROQ_SMALL, GROQ_LARGE, QWEN]);
  });

  it.each([404, 502])("also skips a model whose provider answers %i", async (status) => {
    const { order, call } = await load();
    stubFetch(async () => refusal(status));
    await expect(call(SUPER)).rejects.toThrow();
    expect(order()[0]).toBe(GROQ_QWEN);
  });

  it("keeps the order when the provider refuses only that request", async () => {
    const { order, call } = await load();
    stubFetch(async () => refusal(400));
    await expect(call(SUPER)).rejects.toThrow();
    expect(order()[0]).toBe(SUPER);
  });

  it("judges with the strongest models first, and a paused one still goes to the end", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", undefined);
    const { call } = await load();
    const { getJudgeAiModels, getPrimaryAiModelName } = await import("@/lib/ai/model");
    const judges = () => getJudgeAiModels().map(({ name }) => name);
    expect(judges().slice(0, 4)).toEqual([SUPER, SUPER_FREE, GROQ_QWEN, GROQ_LARGE]);
    expect(judges().at(-1)).toBe(GROQ_SMALL);
    stubFetch(async () => refusal(429));
    await expect(call(SUPER)).rejects.toThrow();
    expect(judges()[0]).toBe(SUPER_FREE);
    expect(judges().at(-1)).toBe(SUPER);
    expect(getPrimaryAiModelName("diagnosis")).toBe(SUPER_FREE);
    expect(getPrimaryAiModelName("message")).toBe(GROQ_QWEN);
  });

  it("asks Groq for little reasoning, which would use up the reply's own token limit", async () => {
    const { call } = await load();
    const fetch = stubFetch(async () => completion());
    await call(GROQ_SMALL);
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toMatchObject({ reasoning_effort: "low" });
  });

  it("answers with the next model in the same message", async () => {
    const { classify } = await load();
    stubFetch(async (_url, init) => modelOf(init).includes("super") ? refusal(429) : completion());
    await expect(classify(SUPER)).resolves.toMatchObject({ intents: answer, model: GROQ_QWEN });
  });

  it("gives up on a model that hangs and answers with the next one", async () => {
    const { classify, order } = await load();
    shortenResponseTimeout();
    stubFetch((_url, init) => modelOf(init).includes("super")
      ? new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)))
      : Promise.resolve(completion()));
    await expect(classify(SUPER)).resolves.toMatchObject({ model: GROQ_QWEN });
    expect(order().at(-1)).toBe(SUPER);
  });

  it("replaces a reply that stalls halfway with the next model's reply", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    const { reply } = await load();
    shortenResponseTimeout();
    stubFetch(async (_url, init) => modelOf(init).includes("super")
      ? streamedEvents([chunk('{"leadReplyText":"Pode')], init.signal)
      : streamedEvents([chunk(JSON.stringify(spoken), "stop"), { usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }]));
    await expect(reply()).resolves.toMatchObject({ ...spoken, model: QWEN });
  });

  it("starts with the model the turn was reserved for, even when another message paused it meanwhile", async () => {
    const { call, classify } = await load();
    stubFetch(async () => refusal(429));
    await expect(call(SUPER)).rejects.toThrow();
    const fetch = stubFetch(async () => completion());
    await expect(classify(SUPER)).resolves.toMatchObject({ model: SUPER });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does the same in the levels that answer in a single call", async () => {
    vi.stubEnv("AI_LIVE_MODE", "true");
    const { call } = await load();
    stubFetch(async () => refusal(429));
    await expect(call(SUPER)).rejects.toThrow();
    const fetch = stubFetch(async () => refusal(400));
    const { simulateLeadResponse } = await import("@/lib/ai/simulator");
    const actor = buildAdminActor();
    const journey = buildJourney({ currentLevel: 3, phase: "simulation" });
    await simulateLeadResponse({ tenant: actor.tenant, user: actor.user, tenantConfig: demoTenantConfig, journey, sessionId: crypto.randomUUID(), levelId: 3, phase: "simulation", message: "Qual impacto isso causa?" },
      { actor, preadmitted: admission(SUPER), admitFallback: async (model) => admission(model) });
    expect(fetch.mock.calls.map(([, init]) => modelOf(init))[0]).toBe(SUPER);
  });
});
