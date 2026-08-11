import { describe, expect, it } from "vitest";
import { splitSseEventBlocks } from "@/hooks/use-simulation-stream";
import { createLeadReplyEventEmitter, createSseStream } from "@/lib/simulation/stream-events";

describe("splitSseEventBlocks", () => {
  it("keeps an incomplete SSE block buffered until its delimiter arrives", () => {
    expect(splitSseEventBlocks('event: token\ndata: {"text":"oi"}\n\nparcial')).toEqual({
      complete: ['event: token\ndata: {"text":"oi"}'],
      remainder: "parcial",
    });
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
