"use client";

import { useRef, useState } from "react";
import { parseSseBlock } from "@/helpers/sse";
import { aiUsageErrorPayloadSchema } from "@/lib/validation/ai-usage";
import type { AiUsageErrorPayload } from "@/types/ai-usage";
import type { StreamState } from "@/types/simulation-ui";

type StreamTerminal = "final" | "error" | null;

type SimulationStreamHandlers<FinalPayload> = {
  onError: (message: string, status: Extract<StreamState["status"], "error" | "interrupted">, aiUsage?: AiUsageErrorPayload) => void;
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
    status: Extract<StreamState["status"], "error" | "interrupted"> = "error",
    aiUsage?: AiUsageErrorPayload
  ) {
    setStreamState({ status, message, aiUsage });
    handlers.onError(message, status, aiUsage);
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
      const aiUsage = aiUsageErrorPayloadSchema.safeParse(data.aiUsage);
      failStream(
        typeof data.error === "string"
          ? data.error
          : "Falha ao persistir consumo da simulação.", "error",
        aiUsage.success ? aiUsage.data : undefined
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

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let terminal: StreamTerminal = null;

    while (terminal === null) {
      const { done, value } = await reader.read();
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
    streamControllerRef.current?.abort();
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
