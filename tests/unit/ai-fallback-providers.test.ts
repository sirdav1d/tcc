import { generateText, Output } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_OPENROUTER_MODEL } from "@/constants/ai";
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
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("OPENROUTER_MODEL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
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
