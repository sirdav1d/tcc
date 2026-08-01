"use client";

import { useRef, useState, useTransition } from "react";
import {
  SimulationChat,
  SimulationCrm,
  SimulationSidebar,
} from "@/components/simulation/simulation-workspace-panels";
import { getPhaseLabel, LEVELS } from "@/helpers/game/levels";
import { parseSseBlock } from "@/helpers/sse";
import type {
  CrmState,
  GameLevelId,
  GamePhase,
  SimulationEvaluation,
  UserRole,
  UserJourney,
} from "@/types/domain";
import type { ChatMessage, StreamState } from "@/types/simulation-ui";

type FinalPayload = {
  evaluation: SimulationEvaluation;
  journey: UserJourney;
};

const initialCrm: CrmState = {
  company: "Acme B2B",
  contactName: "Marina Alves",
  authority: "",
  pain: "",
  budget: "",
  timing: "",
  nextStep: "",
  scheduledAt: "",
  notes: "",
};

export function SimulationWorkspace({
  demoMode,
  initialJourney,
  userRole = "sdr",
}: {
  demoMode?: boolean;
  initialJourney: UserJourney;
  userRole?: UserRole;
}) {
  const { journey, levelId, phase, setJourney, setLevelId, setPhase } =
    useJourneyState(initialJourney);
  const { crm, lastCrmTelemetry, setCrm, setLastCrmTelemetry } = useCrmState();
  const {
    feedback,
    input,
    messages,
    patience,
    sessionId,
    setFeedback,
    setInput,
    setMessages,
    setPatience,
    setSessionId,
  } = useConversationState();
  const {
    isPending,
    setStreamState,
    startTransition,
    streamControllerRef,
    streamState,
  } = useStreamingState();
  const level = LEVELS[levelId];
  const bossLocked =
    phase === "boss" && level.hasBossFight && !journey.bossFightsUnlocked[levelId];
  const isStreaming = streamState.status === "streaming";
  const isBusy = isPending || isStreaming;
  const canEditJourney = demoMode || userRole === "admin";

  function submitMessage() {
    const message = input.trim();

    if (!message || isBusy || bossLocked) {
      return;
    }

    const activeSessionId = sessionId || crypto.randomUUID();
    if (!sessionId) {
      setSessionId(activeSessionId);
    }

    setInput("");
    setStreamState({ status: "streaming", message: "Recebendo resposta do lead..." });
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: message },
      { id: "streaming", role: "assistant", content: "" },
    ]);

    startTransition(async () => {
      const controller = new AbortController();
      let receivedFinal = false;
      let receivedTerminalError = false;
      streamControllerRef.current = controller;

      try {
        const response = await fetch("/api/simulations/message", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message,
            levelId,
            phase,
            sessionId: activeSessionId,
            currentPatience: patience,
            journey,
            crmState: crm,
          }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          failStream(data?.error ?? "Falha ao processar simulação.");
          return;
        }

        if (!response.body) {
          failStream("Falha ao abrir streaming SSE.");
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const event of events) {
            const handled = handleSseEvent(event);
            if (handled === "final") receivedFinal = true;
            if (handled === "error") receivedTerminalError = true;
          }
        }

        if (buffer.trim()) {
          const handled = handleSseEvent(buffer);
          if (handled === "final") receivedFinal = true;
          if (handled === "error") receivedTerminalError = true;
        }

        if (!receivedFinal && !receivedTerminalError) {
          failStream(
            "A resposta foi interrompida antes da avaliacao final.",
            "interrupted"
          );
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          failStream("Resposta interrompida pelo usuário.", "interrupted");
          return;
        }

        failStream("Conexão com a simulação interrompida.", "interrupted");
      } finally {
        if (streamControllerRef.current === controller) {
          streamControllerRef.current = null;
        }
      }
    });
  }

  function cancelStream() {
    streamControllerRef.current?.abort();
  }

  function failStream(
    message: string,
    status: Extract<StreamState["status"], "error" | "interrupted"> = "error"
  ) {
    setFeedback(message);
    setStreamState({ status, message });
    setMessages((current) => current.filter((message) => message.id !== "streaming"));
  }

  function applyJourney(nextJourney: UserJourney) {
    const arenaJourney =
      nextJourney.currentLevel === 0
        ? {
            ...nextJourney,
            currentLevel: 1 as GameLevelId,
            phase: "briefing" as GamePhase,
          }
        : nextJourney;

    setJourney(arenaJourney);
    setLevelId(arenaJourney.currentLevel);
    setPhase(arenaJourney.phase);
  }

  function changeLevel(nextLevelId: GameLevelId) {
    if (nextLevelId === 0) {
      return;
    }

    if (!canEditJourney) {
      setFeedback("A trilha autenticada usa a jornada persistida como fonte de verdade.");
      return;
    }

    setLevelId(nextLevelId);
    setStreamState({ status: "idle" });
  }

  function changePhase(nextPhase: GamePhase) {
    if (demoMode) {
      setPhase(nextPhase);
      setStreamState({ status: "idle" });
      return;
    }

    startTransition(async () => {
      const response = await fetch("/api/game/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set-phase",
          levelId,
          phase: nextPhase,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setFeedback(data?.error ?? "Falha ao mudar fase da jornada.");
        return;
      }

      applyJourney(data.journey as UserJourney);
      setFeedback(`Fase atualizada para ${getPhaseLabel(nextPhase)}.`);
      setStreamState({ status: "idle" });
    });
  }

  async function recordCrmFieldTelemetry(
    field: keyof CrmState,
    value: string,
    nextCrm: CrmState
  ) {
    if (!level.crmRequired || levelId < 4 || isBusy) {
      return;
    }

    const trimmed = value.trim();
    const dedupeKey = `${sessionId}:${String(field)}`;
    const previousValue = lastCrmTelemetry[dedupeKey];

    if ((!trimmed && previousValue === undefined) || previousValue === trimmed) {
      return;
    }

    const activeSessionId = sessionId || crypto.randomUUID();
    if (!sessionId) {
      setSessionId(activeSessionId);
    }

    const response = await fetch("/api/simulations/crm-field", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: activeSessionId,
        levelId,
        phase,
        currentPatience: patience,
        field,
        valueLength: trimmed.length,
        crmState: nextCrm,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setFeedback(data?.error ?? "Falha ao registrar campo do CRM.");
      return;
    }

    setLastCrmTelemetry((current) => ({
      ...current,
      [`${activeSessionId}:${String(field)}`]: trimmed,
    }));
  }

  function handleSseEvent(raw: string) {
    let parsed: ReturnType<typeof parseSseBlock>;

    try {
      parsed = parseSseBlock(raw);
    } catch {
      failStream("Evento SSE inválido recebido da simulação.");
      return "error";
    }

    if (!parsed) return null;

    const event = parsed.event;
    const data: Record<string, unknown> =
      parsed.data && typeof parsed.data === "object"
        ? (parsed.data as Record<string, unknown>)
        : {};

    if (event === "token") {
      const text = typeof data.text === "string" ? data.text : "";
      setMessages((current) =>
        current.map((message) =>
          message.id === "streaming"
            ? { ...message, content: message.content + text }
            : message
        )
      );
    }

    if (event === "replace") {
      const text = typeof data.text === "string" ? data.text : "";
      setMessages((current) =>
        current.map((message) =>
          message.id === "streaming" ? { ...message, content: text } : message
        )
      );
    }

    if (event === "final") {
      const payload = data as FinalPayload;
      setMessages((current) =>
        current.map((message) =>
          message.id === "streaming"
            ? {
                ...message,
                id: crypto.randomUUID(),
                content: payload.evaluation.leadReplyText,
              }
            : message
        )
      );
      setPatience(payload.evaluation.currentPatience);
      setFeedback(payload.evaluation.feedback);
      applyJourney(payload.journey);
      setSessionId("");
      setStreamState({ status: "idle" });
      return "final";
    }

    if (event === "error") {
      failStream(
        typeof data.error === "string"
          ? data.error
          : "Falha ao persistir consumo da simulação."
      );
      return "error";
    }

    return event;
  }

  function updateCrmField(field: keyof CrmState, value: string) {
    setCrm((current) => ({ ...current, [field]: value }));
  }

  function blurCrmField(field: keyof CrmState, value: string) {
    const nextCrm = { ...crm, [field]: value };
    void recordCrmFieldTelemetry(field, value, nextCrm);
  }

  function restartSession() {
    cancelStream();
    setPatience(70);
    setSessionId(crypto.randomUUID());
    setFeedback("Sessão reiniciada. Retome o método do nível.");
    setStreamState({ status: "idle" });
    setMessages((current) => current.slice(0, 1));
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[280px_1fr_340px]">
      <SimulationSidebar
        model={{
          bossLocked,
          canEditJourney,
          isBusy,
          journey,
          level,
          levelId,
          patience,
          phase,
          onLevelChange: changeLevel,
          onPhaseChange: changePhase,
        }}
      />
      <SimulationChat
        model={{
          bossLocked,
          feedback,
          input,
          isBusy,
          isStreaming,
          level,
          messages,
          streamState,
          onCancel: cancelStream,
          onInputChange: setInput,
          onSubmit: submitMessage,
        }}
      />
      <SimulationCrm
        model={{
          crm,
          level,
          levelId,
          phase,
          onFieldBlur: blurCrmField,
          onFieldChange: updateCrmField,
          onRestart: restartSession,
        }}
      />
    </div>
  );
}

function useJourneyState(initialJourney: UserJourney) {
  const arenaJourney = normalizeArenaJourney(initialJourney);
  const [levelId, setLevelId] = useState<GameLevelId>(arenaJourney.currentLevel);
  const [phase, setPhase] = useState<GamePhase>(arenaJourney.phase);
  const [journey, setJourney] = useState<UserJourney>(arenaJourney);

  return { journey, levelId, phase, setJourney, setLevelId, setPhase };
}

function useCrmState() {
  const [crm, setCrm] = useState<CrmState>(initialCrm);
  const [lastCrmTelemetry, setLastCrmTelemetry] = useState<Record<string, string>>(
    {}
  );

  return { crm, lastCrmTelemetry, setCrm, setLastCrmTelemetry };
}

function useConversationState() {
  const [input, setInput] = useState("");
  const [patience, setPatience] = useState(70);
  const [feedback, setFeedback] = useState(
    "Execute o método do nível e preserve a paciência do lead."
  );
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "intro",
      role: "assistant",
      content:
        "Sou o lead virtual. Comece entendendo contexto, impacto e critério antes de apresentar solução.",
    },
  ]);
  const [sessionId, setSessionId] = useState("");

  return {
    feedback,
    input,
    messages,
    patience,
    sessionId,
    setFeedback,
    setInput,
    setMessages,
    setPatience,
    setSessionId,
  };
}

function useStreamingState() {
  const [isPending, startTransition] = useTransition();
  const [streamState, setStreamState] = useState<StreamState>({ status: "idle" });
  const streamControllerRef = useRef<AbortController | null>(null);

  return {
    isPending,
    setStreamState,
    startTransition,
    streamControllerRef,
    streamState,
  };
}

function normalizeArenaJourney(journey: UserJourney): UserJourney {
  if (journey.currentLevel !== 0) {
    return journey;
  }

  return {
    ...journey,
    currentLevel: 1,
    phase: "briefing",
  };
}
