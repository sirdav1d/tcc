import { SimulationStateConflict } from "@/lib/supabase/simulation-store";
import { AiUsageError } from "@/lib/ai/usage-error";

export type SseEventEmitter = (event: string, data: unknown) => void;

type LeadReplyPartial = {
  leadReplyText?: string;
};

export function createSseStream(run: (emit: SseEventEmitter) => Promise<void>, failureMessage = "Não foi possível concluir a simulação. Tente novamente.") {
  const encoder = new TextEncoder();
  let closed = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        controller.close();
      };
      const emit: SseEventEmitter = (event, data) => {
        if (!closed) controller.enqueue(encodeSseEvent(event, data, encoder));
      };

      try {
        await run(emit);
      } catch (error) {
        emit("error", error instanceof AiUsageError
          ? { error: error.message, aiUsage: error.payload }
          : error instanceof SimulationStateConflict ? { code: error.code, error: error.message, attempt: error.attempt }
          : { error: failureMessage });
      } finally {
        close();
      }
    },
    // The client left: the run keeps going without writing to the cancelled stream.
    cancel() {
      closed = true;
    },
  });
}

function encodeSseEvent(event: string, data: unknown, encoder = new TextEncoder()) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function createLeadReplyEventEmitter(emit: SseEventEmitter) {
  let streamedLeadText = "";

  return {
    onPartial(partial: LeadReplyPartial) {
      const text = partial.leadReplyText;
      if (!text) return;

      if (text.startsWith(streamedLeadText)) {
        const delta = text.slice(streamedLeadText.length);
        if (delta) emit("token", { text: delta });
      } else {
        emit("replace", { text });
      }

      streamedLeadText = text;
    },
    complete(finalText: string) {
      if (!streamedLeadText) {
        emit("token", { text: finalText });
        return;
      }

      if (finalText.startsWith(streamedLeadText)) {
        const remainingText = finalText.slice(streamedLeadText.length);
        if (remainingText) emit("token", { text: remainingText });
        return;
      }

      if (finalText !== streamedLeadText) emit("replace", { text: finalText });
    },
  };
}
