import { generateText, Output } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLiveAiModels } from "@/lib/ai/model";
import { expectStreamedReply, structuredReplySchema as schema } from "./support/structured-reply";

const output = { leadReplyText: "Qual impacto isso causa hoje?" };

describe("NVIDIA structured output transport", () => {
  beforeEach(() => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test-key");
    vi.stubEnv("NVIDIA_MODEL", "nvidia/nemotron-3-ultra-550b-a55b");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("authenticates at NVIDIA and validates the JSON schema response", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { role: "assistant", content: JSON.stringify(output) }, finish_reason: "stop", index: 0 }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }));
    vi.stubGlobal("fetch", fetch);

    const result = await generateText({
      model: getLiveAiModels()[0].model,
      maxOutputTokens: 900,
      output: Output.object({ schema }),
      prompt: "Responda em JSON.",
    });

    expect(result.output).toEqual(output);
    expect(result.usage.totalTokens).toBe(15);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(new Headers(request.headers).get("authorization")).toBe("Bearer nvidia-test-key");
    expect(JSON.parse(request.body)).toMatchObject({
      model: "nvidia/nemotron-3-ultra-550b-a55b",
      max_tokens: 900,
      response_format: { type: "json_schema", json_schema: { schema: { required: ["leadReplyText"] } } },
      chat_template_kwargs: { enable_thinking: false },
    });
  });

  it("streams structured output and requests token usage", async () => {
    const chunks = [
      { choices: [{ delta: { role: "assistant", content: JSON.stringify(output) }, index: 0, finish_reason: null }] },
      { choices: [{ delta: {}, index: 0, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
    ];
    const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n";
    const fetch = vi.fn().mockResolvedValue(new Response(body, { headers: { "Content-Type": "text/event-stream" } }));
    vi.stubGlobal("fetch", fetch);

    await expectStreamedReply(getLiveAiModels()[0].model, output);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
      response_format: { type: "json_schema" },
      chat_template_kwargs: { enable_thinking: false },
    });
  });
});
