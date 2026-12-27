import "server-only";
import { Output, streamText } from "ai";
import type { z } from "zod";
import { getAiMaxOutputTokens, getLiveAiModels } from "@/lib/ai/model";

type Candidate = ReturnType<typeof getLiveAiModels>[number];
type ReplyPartial = { leadReplyText?: string };
export type StructuredStreamOptions<S extends z.ZodType> = {
  candidate: Candidate; system: string; prompt: string; schema: S; signal: AbortSignal; maxOutputTokens?: number; temperature?: number;
  // Omit to keep partial text private until the caller validates the complete output.
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>;
};

// Settled outcome: `value` carries either the parsed output or the failure, so callers can settle usage first.
export async function streamStructuredOutput<S extends z.ZodType>(options: StructuredStreamOptions<S>) {
  const started = Date.now();
  const result = streamText({ model: options.candidate.model, abortSignal: options.signal, maxRetries: 0, maxOutputTokens: options.maxOutputTokens ?? getAiMaxOutputTokens(), temperature: options.temperature,
    output: Output.object({ schema: options.schema }), system: options.system, prompt: options.prompt, onError: () => undefined });
  // Attach rejection handlers immediately; structured output can reject before stream exhaustion.
  const output = result.output.then((value) => ({ value }), (error: unknown) => ({ error }));
  const usage = Promise.resolve(result.totalUsage).catch(() => undefined);
  const timing: { ttfbMs: number | null } = { ttfbMs: null };
  let streamError: unknown;
  try { await forwardPartials(result.partialOutputStream as AsyncIterable<ReplyPartial>, started, timing, options.onPartial); }
  catch (error) { streamError = error; }
  const value = streamError ? { error: streamError } : await output;
  const reported = await usage;
  // A failure without reported usage leaves nothing to settle here; rethrowing lets the guarded attempt record it.
  if ("error" in value && !(Number.isInteger(reported?.inputTokens) && Number.isInteger(reported?.outputTokens))) throw value.error;
  return { value, usage: reported, ttfbMs: timing.ttfbMs };
}

async function forwardPartials(stream: AsyncIterable<ReplyPartial>, started: number, timing: { ttfbMs: number | null }, onPartial: StructuredStreamOptions<z.ZodType>["onPartial"]) {
  let last = "";
  for await (const partial of stream) {
    const text = partial.leadReplyText;
    if (!text || text === last) continue;
    timing.ttfbMs ??= Date.now() - started;
    last = text;
    await onPartial?.({ leadReplyText: text });
  }
}
