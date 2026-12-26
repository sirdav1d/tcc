import { generateText, Output } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estimateAiCostUsd } from "@/helpers/ai/costs";
import { AI_GATEWAY_FREE_MODELS, AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS, DEFAULT_NVIDIA_MODEL, DEFAULT_OPENROUTER_MODEL, NVIDIA_API_BASE_URL, OPENROUTER_FALLBACK_MODELS, OPENROUTER_REASONING_MODELS } from "@/constants/ai";
import { getLiveAiModels } from "@/lib/ai/model";
import { expectStreamedReply, structuredReplySchema as schema } from "./support/structured-reply";

const output = { leadReplyText: "Precisamos reduzir o retrabalho." };

function completionResponse() {
  return Response.json({
    id: "completion-test", created: 0, model: "test-model",
    choices: [{ message: { role: "assistant", content: JSON.stringify(output) }, index: 0, finish_reason: "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  });
}

describe("fallback provider transport", () => {
  beforeEach(() => {
    vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    vi.stubEnv("OPENROUTER_MODEL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses NVIDIA's endpoint and schema contract without spending the output budget on thinking", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
    vi.stubEnv("NVIDIA_MODEL", undefined);
    const fetch = vi.fn().mockResolvedValue(completionResponse());
    vi.stubGlobal("fetch", fetch);
    const result = await generateText({ model: getLiveAiModels()[0].model, output: Output.object({ schema }), prompt: "Responda em JSON." });
    expect(result.output).toEqual(output);
    expect(result.usage.totalTokens).toBe(15);
    expect(fetch.mock.calls[0][0]).toBe(`${NVIDIA_API_BASE_URL}/chat/completions`);
    expect(new Headers(fetch.mock.calls[0][1].headers).get("authorization")).toBe("Bearer nvidia-test-key");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      model: DEFAULT_NVIDIA_MODEL,
      response_format: { type: "json_schema" },
      chat_template_kwargs: { enable_thinking: false },
    });
  });

  it("retains NVIDIA's usage from the final SSE event while reading structured output", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
    const events = [
      { id: "nvidia-stream", created: 0, model: "test", choices: [{ index: 0, delta: { role: "assistant", content: JSON.stringify(output) }, finish_reason: null }] },
      { id: "nvidia-stream", created: 0, model: "test", choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      { id: "nvidia-stream", created: 0, model: "test", choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
    ];
    const fetch = vi.fn().mockResolvedValue(new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } }));
    vi.stubGlobal("fetch", fetch);
    await expectStreamedReply(getLiveAiModels()[0].model, output);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ stream: true, stream_options: { include_usage: true } });
  });

  it("uses an available free OpenRouter model with reasoning disabled", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    const fetch = vi.fn().mockResolvedValue(completionResponse());
    vi.stubGlobal("fetch", fetch);

    const result = await generateText({
      model: getLiveAiModels()[0].model,
      output: Output.object({ schema }),
      prompt: "Responda em JSON.",
    });

    expect(result.output).toEqual(output);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      model: DEFAULT_OPENROUTER_MODEL,
      reasoning: { enabled: false },
      response_format: { type: "json_schema" },
    });
  });

  it.each([undefined, "nvidia/nemotron-3.5-super-vl-120b-a12b"])("queues only free OpenRouter models, starting with the default, when the configured one is %s", (configured) => {
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", configured);
    expect(getLiveAiModels().map(({ name }) => name)).toEqual([DEFAULT_OPENROUTER_MODEL, ...OPENROUTER_FALLBACK_MODELS].map((model) => `openrouter/${model}`));
  });

  it("puts the configured free OpenRouter model first, without repeating it", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    vi.stubEnv("OPENROUTER_MODEL", OPENROUTER_FALLBACK_MODELS[0]);
    const names = getLiveAiModels().map(({ name }) => name);
    expect(names[0]).toBe(`openrouter/${OPENROUTER_FALLBACK_MODELS[0]}`);
    expect(new Set(names).size).toBe(names.length);
  });

  it("keeps a little reasoning on the model that refuses to run without it", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "openrouter-test-key");
    const [model] = OPENROUTER_REASONING_MODELS;
    vi.stubEnv("OPENROUTER_MODEL", model);
    const fetch = vi.fn().mockResolvedValue(completionResponse());
    vi.stubGlobal("fetch", fetch);
    await generateText({ model: getLiveAiModels()[0].model, output: Output.object({ schema }), prompt: "Responda em JSON." });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ model, reasoning: { effort: "low", exclude: true } });
  });

  describe("Vercel AI Gateway", () => {
    const useGateway = () => {
      vi.stubEnv("AI_GATEWAY_API_KEY", "gateway-test-key");
      const fetch = vi.fn().mockResolvedValue(Response.json({ content: [{ type: "text", text: JSON.stringify(output) }], finishReason: { unified: "stop", raw: "stop" }, warnings: [],
        usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } } }));
      vi.stubGlobal("fetch", fetch);
      return fetch;
    };
    it("answers last, only with free models, when every provider is configured", () => {
      useGateway();
      for (const key of ["NVIDIA_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY"]) vi.stubEnv(key, "test-key");
      const names = getLiveAiModels().map(({ name }) => name);
      const expected = AI_GATEWAY_FREE_MODELS.map((model) => `vercel/${model}`);
      expect(names.slice(-expected.length)).toEqual(expected);
      expect(new Set(names.map((name) => name.split("/")[0]))).toEqual(new Set(["nvidia", "groq", "openrouter", "vercel"]));
      expect(names.map((model) => estimateAiCostUsd({ model, promptTokens: 1, completionTokens: 1 })).slice(-expected.length)).toEqual(expected.map(() => 0));
    });
    it("stays out of the queue without its key", () => {
      vi.stubEnv("AI_GATEWAY_API_KEY", "");
      expect(getLiveAiModels()).toEqual([]);
    });
    it("writes the expected format in the instructions, for the model that ignores the response format", async () => {
      const fetch = useGateway();
      const [model] = AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS;
      const candidate = getLiveAiModels().find(({ name }) => name === `vercel/${model}`)!;
      const result = await generateText({ model: candidate.model, output: Output.object({ schema }), prompt: "Responda em JSON." });
      expect(result.output).toEqual(output);
      const [, init] = fetch.mock.calls[0];
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer gateway-test-key");
      const body = JSON.parse(init.body);
      expect(body.reasoning).toBe("none");
      expect(body.prompt[0]).toMatchObject({ role: "system", content: expect.stringContaining("leadReplyText") });
    });
  });

  it("adapts Groq's non-streaming structured response to the simulator stream", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-test-key");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");
    const fetch = vi.fn().mockResolvedValue(completionResponse());
    vi.stubGlobal("fetch", fetch);

    await expectStreamedReply(getLiveAiModels()[0].model, output);
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.stream).not.toBe(true);
    expect(body.response_format.type).toBe("json_schema");
  });
});
