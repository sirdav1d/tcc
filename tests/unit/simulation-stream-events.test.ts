import { describe, expect, it } from "vitest";
import { splitSseEventBlocks } from "@/helpers/sse";
import { createLeadReplyEventEmitter, createSseStream } from "@/lib/simulation/stream-events";
import { AiUsageError } from "@/lib/ai/usage-error";

describe("splitSseEventBlocks", () => {
  it("recognizes CRLF event boundaries without losing an unfinished event", () => {
    expect(splitSseEventBlocks('event: token\r\ndata: {"text":"oi"}\r\n\r\nevent: final\r')).toEqual({
      complete: ['event: token\r\ndata: {"text":"oi"}'],
      remainder: 'event: final\r',
    });
  });
  it("keeps an incomplete SSE block buffered until its delimiter arrives", () => {
    expect(splitSseEventBlocks('event: token\ndata: {"text":"oi"}\n\nparcial')).toEqual({
      complete: ['event: token\ndata: {"text":"oi"}'],
      remainder: "parcial",
    });
  });

  it("returns every complete non-empty block and an empty final remainder", () => {
    expect(splitSseEventBlocks("event: token\ndata: {}\n\n\n\nevent: final\ndata: {}\n\n")).toEqual({
      complete: ["event: token\ndata: {}", "event: final\ndata: {}"],
      remainder: "",
    });
    expect(splitSseEventBlocks("")).toEqual({ complete: [], remainder: "" });
  });
});

describe("createLeadReplyEventEmitter", () => {
  it("emits only the missing final suffix after partial lead text", () => {
    const events: Array<{ event: string; data: unknown }> = [];
    const emitter = createLeadReplyEventEmitter((event, data) => events.push({ event, data }));

    emitter.onPartial({ leadReplyText: "Olá" });
    emitter.onPartial({ leadReplyText: "Olá, Marina" });
    emitter.complete("Olá, Marina. Como pode ajudar?");

    expect(events).toEqual([
      { event: "token", data: { text: "Olá" } },
      { event: "token", data: { text: ", Marina" } },
      { event: "token", data: { text: ". Como pode ajudar?" } },
    ]);
  });

  it("replaces divergent partial and final text without repeating an identical final reply", () => {
    const events: Array<{ event: string; data: unknown }> = [];
    const emitter = createLeadReplyEventEmitter((event, data) => events.push({ event, data }));

    emitter.onPartial({});
    emitter.onPartial({ leadReplyText: "Primeira resposta" });
    emitter.onPartial({ leadReplyText: "Resposta corrigida" });
    emitter.complete("Resposta corrigida");

    expect(events).toEqual([
      { event: "token", data: { text: "Primeira resposta" } },
      { event: "replace", data: { text: "Resposta corrigida" } },
    ]);
  });

  it("sends the full final reply when no partial reply was produced", () => {
    const events: Array<{ event: string; data: unknown }> = [];
    const emitter = createLeadReplyEventEmitter((event, data) => events.push({ event, data }));

    emitter.complete("Resposta final");

    expect(events).toEqual([{ event: "token", data: { text: "Resposta final" } }]);
  });

  it("replaces a final reply that no longer matches the streamed partial", () => {
    const events: Array<{ event: string; data: unknown }> = [];
    const emitter = createLeadReplyEventEmitter((event, data) => events.push({ event, data }));

    emitter.onPartial({ leadReplyText: "Resposta provisória" });
    emitter.complete("Resposta final revisada");

    expect(events).toEqual([
      { event: "token", data: { text: "Resposta provisória" } },
      { event: "replace", data: { text: "Resposta final revisada" } },
    ]);
  });

  it("suppresses zero-length deltas and replaces a shorter corrected partial", () => {
    const events: Array<{ event: string; data: unknown }> = [];
    const emitter = createLeadReplyEventEmitter((event, data) => events.push({ event, data }));

    emitter.onPartial({ leadReplyText: "Resposta completa" });
    emitter.onPartial({ leadReplyText: "Resposta completa" });
    emitter.onPartial({ leadReplyText: "Resposta" });
    emitter.complete("Resposta");

    expect(events).toEqual([
      { event: "token", data: { text: "Resposta completa" } },
      { event: "replace", data: { text: "Resposta" } },
    ]);
  });
});

describe("createSseStream", () => {
  it("serializes emitted events and closes after the simulation work completes", async () => {
    const stream = createSseStream(async (emit) => {
      emit("token", { text: "Olá" });
      emit("final", { saved: true });
    });

    expect(await readStream(stream)).toBe(
      'event: token\ndata: {"text":"Olá"}\n\nevent: final\ndata: {"saved":true}\n\n'
    );
  });

  it("turns a failed simulation worker into the public SSE error event", async () => {
    const stream = createSseStream(async () => {
      throw new Error("provider timeout");
    });

    expect(await readStream(stream)).toBe(
      'event: error\ndata: {"error":"Não foi possível concluir a simulação. Tente novamente."}\n\n'
    );
  });

  it("emits the caller's failure message for a common error", async () => {
    const stream = createSseStream(async () => {
      throw new Error("provider timeout");
    }, "Mensagem da abertura.");

    expect(await readStream(stream)).toBe('event: error\ndata: {"error":"Mensagem da abertura."}\n\n');
  });

  it("keeps the usage error message over the caller's failure message", async () => {
    const usageError = new AiUsageError("ai-limit-reached");
    const stream = createSseStream(async () => {
      throw usageError;
    }, "Mensagem da abertura.");
    const body = await readStream(stream);

    expect(body).toContain(JSON.stringify(usageError.message));
    expect(body).not.toContain("Mensagem da abertura.");
  });

  it("preserves prior deltas before a terminal public error event", async () => {
    const stream = createSseStream(async (emit) => {
      emit("token", { text: "delta" });
      throw new Error("private provider details");
    });
    const body = await readStream(stream);

    expect(body).toContain('event: token\ndata: {"text":"delta"}\n\n');
    expect(body).toContain("event: error");
    expect(body).not.toContain("private provider details");
  });
});

async function readStream(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let body = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) return body;
    body += decoder.decode(value, { stream: true });
  }
}
