"use client";

import { useRef, useState } from "react";
import { parseSseBlock } from "@/helpers/sse";
import type { StreamState } from "@/types/simulation-ui";

type StreamTerminal = "final" | "error" | null;

type SimulationStreamHandlers<FinalPayload> = {
  onError: (message: string, status: Extract<StreamState["status"], "error" | "interrupted">) => void;
  onFinal: (payload: FinalPayload) => void;
  onReplace: (text: string) => void;
  onToken: (text: string) => void;
};

export function splitSseEventBlocks(buffer: string) {
  const blocks = buffer.split("\n\n");

  return {
    complete: blocks.slice(0, -1).filter(Boolean),
    remainder: blocks.at(-1) ?? "",
  };
}

export function useSimulationStream<FinalPayload>(
  handlers: SimulationStreamHandlers<FinalPayload>
) {
  const [streamState, setStreamState] = useState<StreamState>({ status: "idle" });
  const streamControllerRef = useRef<AbortController | null>(null);

  function failStream(
    message: string,
    status: Extract<StreamState["status"], "error" | "interrupted"> = "error"
  ) {
    setStreamState({ status, message });
    handlers.onError(message, status);
  }

  function handleSseEvent(raw: string): StreamTerminal {
    let parsed: ReturnType<typeof parseSseBlock>;

    try {
      parsed = parseSseBlock(raw);
    } catch {
      failStream("Evento SSE inválido recebido da simulação.");
      return "error";
    }

    if (!parsed) return null;
    const data = isRecord(parsed.data) ? parsed.data : {};

    if (parsed.event === "token") {
      handlers.onToken(readText(data));
      return null;
    }

    if (parsed.event === "replace") {
      handlers.onReplace(readText(data));
      return null;
    }

    if (parsed.event === "final") {
      handlers.onFinal(data as FinalPayload);
      setStreamState({ status: "idle" });
      return "final";
    }

    if (parsed.event === "error") {
      failStream(
        typeof data.error === "string"
          ? data.error
          : "Falha ao persistir consumo da simulação."
      );
      return "error";
    }

    return null;
  }

  async function readResponse(response: Response) {
    if (!response.body) {
      failStream("Falha ao abrir streaming SSE.");
      return "error" as const;
    }

    const controller = streamControllerRef.current;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let terminal: StreamTerminal = null;

    while (terminal === null) {
      const { done, value } = await reader.read();
      if (controller?.signal.aborted || streamControllerRef.current !== controller) { await reader.cancel(); return "error" as const; }
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = splitSseEventBlocks(buffer);
      buffer = blocks.remainder;
      terminal = handleBlocks(blocks.complete, handleSseEvent);
    }

    if (terminal === null && buffer.trim()) {
      terminal = handleSseEvent(buffer);
    }

    return terminal;
  }

  function start() {
    const controller = new AbortController();
    streamControllerRef.current = controller;
    setStreamState({ status: "streaming", message: "Recebendo resposta do lead..." });
    return controller;
  }

  function cancel() {
    const controller = streamControllerRef.current;
    streamControllerRef.current = null;
    controller?.abort();
    if (controller) failStream("Resposta interrompida pelo usuário.", "interrupted");
  }

  function clearController(controller: AbortController) {
    if (streamControllerRef.current === controller) {
      streamControllerRef.current = null;
    }
  }

  return {
    cancel,
    clearController,
    failStream,
    readResponse,
    isCurrentController: (controller: AbortController) => streamControllerRef.current === controller,
    start,
    streamState,
  };
}

function handleBlocks(
  blocks: string[],
  handleSseEvent: (block: string) => StreamTerminal
) {
  for (const block of blocks) {
    const terminal = handleSseEvent(block);
    if (terminal) return terminal;
  }

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(data: Record<string, unknown>) {
  return typeof data.text === "string" ? data.text : "";
}
