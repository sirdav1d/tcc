import { Output, streamText, type LanguageModel } from "ai";
import { z } from "zod";
import { expect } from "vitest";

export const structuredReplySchema = z.object({ leadReplyText: z.string() });

export async function expectStreamedReply(model: LanguageModel, expected: { leadReplyText: string }) {
  const result = streamText({
    model,
    output: Output.object({ schema: structuredReplySchema }),
    prompt: "Responda em JSON.",
  });
  const partials = [];
  for await (const partial of result.partialOutputStream) partials.push(partial);

  expect(await result.output).toEqual(expected);
  expect(partials).toContainEqual(expected);
  expect((await result.totalUsage).totalTokens).toBe(15);
}
