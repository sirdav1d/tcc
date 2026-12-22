"use client";

import { useEffect, useRef, useState } from "react";
import { SIMULATION_STREAM_FAILURE_MESSAGE } from "@/constants/simulation";
import { parseSseBlock, splitSseEventBlocks } from "@/helpers/sse";
import { aiUsageErrorPayloadSchema } from "@/lib/validation/ai-usage";
import type { AiUsageErrorPayload } from "@/types/ai-usage";
import { z } from "zod";
import { attemptViewSchema, simulationTurnResultSchema, simulationTurnRejectionSchema } from "@/lib/validation/simulation";
import type { TurnResult, AttemptView } from "@/types/simulation";
import type { StreamState } from "@/types/simulation-ui";

type StreamTerminal = "final" | "error" | null;

type SimulationStreamHandlers = {
  onError: (message: string, status: Extract<StreamState["status"], "error" | "interrupted">, aiUsage?: AiUsageErrorPayload) => void;
  onFinal: (payload: TurnResult) => void;
  onLead?: (name: string) => void;
  onOpened?: (attempt: AttemptView) => void;
  onConflict?: (attempt: AttemptView | null) => void;
  onReplace: (text: string) => void;
  onToken: (text: string) => void;
};


export function useSimulationStream(
  handlers: SimulationStreamHandlers
) {
  const [streamState, setStreamState] = useState<StreamState>({ status: "idle" });
  const streamControllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => streamControllerRef.current?.abort(), []);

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
      failStream(SIMULATION_STREAM_FAILURE_MESSAGE);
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

    if (parsed.event === "lead") {
      if (typeof data.name === "string") handlers.onLead?.(data.name);
      return null;
    }

    if (parsed.event === "opened") return openStream(data);
    if (parsed.event === "final") return finishStream(data);
    if (parsed.event === "error") return rejectStream(data);

    return null;
  }


  function finishStream(data: Record<string, unknown>): StreamTerminal {
    const final = simulationTurnResultSchema.safeParse(data);
    if (!final.success) { failStream(SIMULATION_STREAM_FAILURE_MESSAGE); return "error"; }
    handlers.onFinal(final.data as TurnResult);
    setStreamState({ status: "idle" });
    return "final";
  }

  function openStream(data: Record<string, unknown>): StreamTerminal {
    const opened = z.object({ attempt: attemptViewSchema }).safeParse(data);
    if (!opened.success) { failStream(SIMULATION_STREAM_FAILURE_MESSAGE); return "error"; }
    handlers.onOpened?.(opened.data.attempt as AttemptView);
    setStreamState({ status: "idle" });
    return "final";
  }

  function rejectStream(data: Record<string, unknown>): StreamTerminal {
    const rejection = simulationTurnRejectionSchema.safeParse(data);
    if (rejection.success) handlers.onConflict?.(rejection.data.attempt as AttemptView | null);
    const aiUsage = aiUsageErrorPayloadSchema.safeParse(data.aiUsage);
    failStream(
      typeof data.error === "string" ? data.error : SIMULATION_STREAM_FAILURE_MESSAGE,
      "error", aiUsage.success ? aiUsage.data : undefined
    );
    return "error";
  }

  async function readResponse(response: Response) {
    if (!response.body) {
      failStream(SIMULATION_STREAM_FAILURE_MESSAGE);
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
    if (controller) failStream("Você interrompeu a resposta do lead. Atualize a conversa para continuar.", "interrupted");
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
