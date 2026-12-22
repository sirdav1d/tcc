import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef, useState } from "react";
import { describe, expect, it } from "vitest";
import { SIMULATION_STREAM_FAILURE_MESSAGE } from "@/constants/simulation";
import { buildTurnResult } from "./support/attempt";
import { useSimulationStream } from "@/hooks/use-simulation-stream";

function streamedResponse(chunks: string[]) {
  const encoder = new TextEncoder();

  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    })
  );
}

function StreamHarness({ response }: { response: Response }) {
  const [events, setEvents] = useState<string[]>([]);
  const [terminal, setTerminal] = useState("pending");
  const stream = useSimulationStream({
    onError: (message, status, aiUsage) => setEvents((current) => [
      ...current,
      `${status}:${message}:${aiUsage?.limit ?? "unknown"}:${aiUsage?.used ?? "unknown"}:${aiUsage?.renewsAt ?? "unknown"}`,
    ]),
    onFinal: (payload) => setEvents((current) => [...current, `final:${payload.evaluation.leadReplyText}`]),
    onReplace: (text) => setEvents((current) => [...current, `replace:${text}`]),
    onToken: (text) => setEvents((current) => [...current, `token:${text}`]),
  });

  return (
    <div>
      <button
        onClick={() => {
          void stream.readResponse(response).then((result) => setTerminal(result ?? "none"));
        }}
        type="button"
      >
        Ler stream
      </button>
      <output aria-label="eventos">{events.join("|")}</output>
      <output aria-label="terminal">{terminal}</output>
      <output aria-label="estado">{stream.streamState.status}</output>
      <output aria-label="detalhes da cota">{JSON.stringify(stream.streamState.aiUsage)}</output>
    </div>
  );
}

function StreamControllerHarness() {
  const firstController = useRef<AbortController | null>(null);
  const secondController = useRef<AbortController | null>(null);
  const [aborted, setAborted] = useState("pending");
  const stream = useSimulationStream({
    onError: () => undefined,
    onFinal: () => undefined,
    onReplace: () => undefined,
    onToken: () => undefined,
  });

  return (
    <div>
      <button
        onClick={() => {
          firstController.current = stream.start();
        }}
        type="button"
      >
        Iniciar primeira
      </button>
      <button
        onClick={() => {
          secondController.current = stream.start();
        }}
        type="button"
      >
        Iniciar segunda
      </button>
      <button
        onClick={() => {
          if (firstController.current) stream.clearController(firstController.current);
        }}
        type="button"
      >
        Limpar primeira
      </button>
      <button
        onClick={() => {
          stream.cancel();
          setAborted(
            `${firstController.current?.signal.aborted}:${secondController.current?.signal.aborted}`
          );
        }}
        type="button"
      >
        Cancelar
      </button>
      <output aria-label="estado controlador">{stream.streamState.status}</output>
      <output aria-label="cancelamento">{aborted}</output>
    </div>
  );
}

describe("useSimulationStream", () => {
  it("reassembles chunks, applies token and replacement, then completes on final", async () => {
    render(
      <StreamHarness
        response={streamedResponse([
          'event: token\ndata: {"text":"Olá"}\n\nevent: replace\ndata: {"text":"Olá, Marina"}\n\nevent:',
          ` final\ndata: ${JSON.stringify({...buildTurnResult("22222222-2222-4222-8222-222222222222"), evaluation:{...buildTurnResult("22222222-2222-4222-8222-222222222222").evaluation,leadReplyText:"saved"}})}\n\n`,
        ])}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Ler stream" }));

    await waitFor(() => {
      expect(screen.getByLabelText("eventos").textContent).toBe(
        "token:Olá|replace:Olá, Marina|final:saved"
      );
      expect(screen.getByLabelText("terminal").textContent).toBe("final");
      expect(screen.getByLabelText("estado").textContent).toBe("idle");
    });
  });

  it("reports a malformed SSE payload instead of accepting an untrusted event", async () => {
    render(
      <StreamHarness
        response={streamedResponse(['event: token\ndata: {"text":\n\n'])}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Ler stream" }));

    await waitFor(() => {
      expect(screen.getByLabelText("eventos").textContent).toBe(
        `error:${SIMULATION_STREAM_FAILURE_MESSAGE}:unknown:unknown:unknown`
      );
      expect(screen.getByLabelText("terminal").textContent).toBe("error");
      expect(screen.getByLabelText("estado").textContent).toBe("error");
    });
  });

  it("uses the server error message and stops before later events", async () => {
    render(
      <StreamHarness
        response={streamedResponse([
          'event: error\ndata: {"error":"Sessão expirada"}\n\nevent: token\ndata: {"text":"ignorar"}\n\n',
        ])}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Ler stream" }));

    await waitFor(() => {
      expect(screen.getByLabelText("eventos").textContent).toBe("error:Sessão expirada:unknown:unknown:unknown");
      expect(screen.getByLabelText("eventos").textContent).not.toContain("ignorar");
      expect(screen.getByLabelText("terminal").textContent).toBe("error");
    });
  });

  it("reports a missing response body as a stream failure", async () => {
    render(<StreamHarness response={new Response(null)} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Ler stream" }));
    });

    await waitFor(() => {
      expect(screen.getByLabelText("eventos").textContent).toBe(
        `error:${SIMULATION_STREAM_FAILURE_MESSAGE}:unknown:unknown:unknown`
      );
      expect(screen.getByLabelText("terminal").textContent).toBe("error");
    });
  });

  it("processes the final unterminated SSE block before the body closes", async () => {
    render(
      <StreamHarness
        response={streamedResponse(['event: token\ndata: {"text":"sem delimitador"}'])}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Ler stream" }));

    await waitFor(() => {
      expect(screen.getByLabelText("eventos").textContent).toBe("token:sem delimitador");
      expect(screen.getByLabelText("terminal").textContent).toBe("none");
    });
  });

  it("preserves a validated quota payload from a terminal SSE error", async () => {
    const aiUsage = {
      code: "ai-limit-reached",
      error: "Limite mensal",
      href: "/perfil",
      limit: 500,
      used: 720,
      renewsAt: "2026-10-01T03:00:00Z",
    };
    render(<StreamHarness response={streamedResponse([
      `event: error\ndata: ${JSON.stringify({ error: "Limite mensal", aiUsage })}\n\n`,
    ])} />);

    fireEvent.click(screen.getByRole("button", { name: "Ler stream" }));

    await waitFor(() => {
      expect(JSON.parse(screen.getByLabelText("detalhes da cota").textContent ?? "null")).toEqual(aiUsage);
      expect(screen.getByLabelText("eventos").textContent).toContain(":500:720:2026-10-01T03:00:00Z");
    });
  });

  it("keeps the latest controller active when an older request finishes", () => {
    render(<StreamControllerHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Iniciar primeira" }));
    fireEvent.click(screen.getByRole("button", { name: "Iniciar segunda" }));
    fireEvent.click(screen.getByRole("button", { name: "Limpar primeira" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.getByLabelText("estado controlador").textContent).toBe("interrupted");
    expect(screen.getByLabelText("cancelamento").textContent).toBe("false:true");
  });
});

it("rejects a structurally invalid final event",async()=>{render(<StreamHarness response={streamedResponse(['event: final\ndata: {"evaluation":{"feedback":"incompleto"}}\n\n'])}/>);fireEvent.click(screen.getByRole("button",{name:"Ler stream"}));await waitFor(()=>expect(screen.getByLabelText("terminal").textContent).toBe("error"));expect(screen.getByLabelText("eventos").textContent).not.toContain("final:");});
