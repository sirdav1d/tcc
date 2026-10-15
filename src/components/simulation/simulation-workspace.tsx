"use client";

import { useRef, useTransition } from "react";
import { MAX_SIMULATION_HISTORY_MESSAGES } from "@/constants/game";
import { recordCrmFieldAction } from "@/actions/crm";
import { setPhaseAction } from "@/actions/game";
import {
  SimulationChat,
  SimulationCrm,
  SimulationSidebar,
} from "@/components/simulation/simulation-workspace-panels";
import { getPhaseLabel, LEVELS } from "@/helpers/game/levels";
import { useSimulationSession } from "@/hooks/use-simulation-session";
import { useSimulationStream } from "@/hooks/use-simulation-stream";
import type {
  CrmState,
  GameLevelId,
  GamePhase,
  SimulationEvaluation,
  SimulationHistoryMessage,
  UserRole,
  UserJourney,
} from "@/types/domain";

type FinalPayload = {
  evaluation: SimulationEvaluation;
  journey: UserJourney;
  sessionStatus?: "active" | "completed" | "game_over";
};

type SimulationWorkspaceProps = {
  demoMode?: boolean;
  initialJourney: UserJourney;
  userRole?: UserRole;
};

export function SimulationWorkspace({
  demoMode,
  initialJourney,
  userRole = "sdr",
}: SimulationWorkspaceProps) {
  const session = useSimulationSession(initialJourney, demoMode);
  const [isPending, startTransition] = useTransition();
  const queuedCrm = useRef(new Map<keyof CrmState, string>());
  const crmFlush = useRef<Promise<boolean> | null>(null);
  const stream = useSimulationStream<FinalPayload>({
    onError: (message) => {
      session.setFeedback(message);
      session.removeStreamingMessage();
    },
    onFinal: (payload) => {
      session.completeStreamingMessage(payload.evaluation.leadReplyText);
      session.setPatience(payload.evaluation.currentPatience);
      session.setFeedback(payload.evaluation.feedback);
      session.applyJourney(payload.journey);
      if (payload.sessionStatus && payload.sessionStatus !== "active") {
        session.startNewAttempt(payload.journey, payload.evaluation.feedback);
        session.setCrm((current) => ({ ...current, ...Object.fromEntries(queuedCrm.current) }));
      }
    },
    onReplace: session.replaceStreamingMessage,
    onToken: session.appendStreamingToken,
  });
  const level = LEVELS[session.levelId];
  const bossLocked = isBossLocked(session.journey, session.levelId, session.phase);
  const isStreaming = stream.streamState.status === "streaming";
  const isBusy = isPending || isStreaming;
  const canEditJourney = demoMode || userRole === "admin";

  function submitMessage() {
    const message = session.input.trim();
    if (!message || isBusy || bossLocked) return;

    const activeSessionId = session.getOrCreateSessionId();
    session.setInput("");
    session.appendUserMessage(message);
    const controller = stream.start();
    startTransition(async () => {
      if (!await flushCrmQueue()) { stream.cancel(); return; }
      await runSimulationRequest({
        controller,
        crm: session.crm,
        currentPatience: demoMode ? session.patience : undefined,
        journey: session.journey,
        levelId: session.levelId,
        message,
        phase: session.phase,
        sessionId: activeSessionId,
        turnId: crypto.randomUUID(),
        history: demoMode ? session.messages.filter((item) => item.id !== "intro" && item.id !== "streaming").slice(-MAX_SIMULATION_HISTORY_MESSAGES).map(({ role, content }) => ({ role, content })) : undefined,
        stream,
      });
      await flushCrmQueue();
    });
  }

  function startLevelAttempt(nextJourney: UserJourney) {
    stream.cancel();
    queuedCrm.current.clear();
    const nextLevel = LEVELS[nextJourney.currentLevel];
    session.startNewAttempt(
      nextJourney,
      `Nova tentativa iniciada em ${nextLevel.title}. Revise o briefing antes de conversar.`
    );
  }

  function changeLevel(nextLevelId: GameLevelId) {
    if (nextLevelId === 0) return;
    if (!canEditJourney) {
      session.setFeedback("A trilha autenticada usa a jornada persistida como fonte de verdade.");
      return;
    }

    if (demoMode) {
      startLevelAttempt({
        ...session.journey,
        currentLevel: nextLevelId,
        phase: "briefing",
      });
      return;
    }

    startTransition(async () => {
      const result = await setPhaseAction({
        action: "set-phase",
        levelId: nextLevelId,
        phase: "briefing",
      });

      if (!result.ok) {
        session.setFeedback(result.error);
        return;
      }

      startLevelAttempt(result.journey);
    });
  }

  function changePhase(nextPhase: GamePhase) {
    if (demoMode) {
      startLevelAttempt({ ...session.journey, phase: nextPhase });
      return;
    }

    startTransition(async () => {
      const result = await setPhaseAction({
        action: "set-phase",
        levelId: session.levelId,
        phase: nextPhase,
      });

      if (!result.ok) {
        session.setFeedback(result.error);
        return;
      }

      stream.cancel();
      queuedCrm.current.clear();
      session.startNewAttempt(result.journey, `Fase atualizada para ${getPhaseLabel(nextPhase)}.`);
    });
  }

  function updateCrmField(field: keyof CrmState, value: string) {
    session.setCrm((current) => ({ ...current, [field]: value }));
  }

  function blurCrmField(field: keyof CrmState, value: string) {
    if (!level.crmRequired || (session.phase !== "simulation" && session.phase !== "boss")) return;
    const activeSessionId = session.getOrCreateSessionId();
    if (!shouldRecordCrmTelemetry({ field, isBusy: false, lastTelemetry: session.lastCrmTelemetry,
      levelId: session.levelId, levelRequiresCrm: true, sessionId: activeSessionId, value })) return;
    queuedCrm.current.set(field, value);
    if (!isBusy) startTransition(async () => { await flushCrmQueue(); });
  }

  function flushCrmQueue(): Promise<boolean> {
    if (crmFlush.current) return crmFlush.current;
    const pending = persistCrmQueue();
    crmFlush.current = pending;
    void pending.finally(() => { crmFlush.current = null; });
    return pending;
  }

  async function persistCrmQueue() {
    const currentJourney = session.getCurrentJourney();
    if (currentJourney.phase !== "simulation" && currentJourney.phase !== "boss") return true;
    const activeSessionId = session.getOrCreateSessionId();
    for (const [field, value] of queuedCrm.current) {
      const result = await recordCrmFieldAction({
        sessionId: activeSessionId,
        levelId: currentJourney.currentLevel,
        phase: currentJourney.phase,
        field, valueLength: value.trim().length,
        crmState: session.getCurrentCrm(),
      });
      if (!result.ok) { session.setFeedback(result.error); return false; }
      session.setLastCrmTelemetry((current) => ({ ...current, [getTelemetryKey(activeSessionId, field)]: value.trim() }));
      if (queuedCrm.current.get(field) === value) queuedCrm.current.delete(field);
    }
    return true;
  }

  function restartSession() {
    stream.cancel();
    queuedCrm.current.clear();
    session.restartSession();
  }

  return (
    <div
      className={
        level.crmRequired
          ? "grid min-w-0 items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)_340px]"
          : "grid min-w-0 items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)]"
      }
    >
      <SimulationSidebar
        model={{
          bossLocked,
          canEditJourney,
          isBusy,
          journey: session.journey,
          level,
          levelId: session.levelId,
          patience: session.patience,
          phase: session.phase,
          onLevelChange: changeLevel,
          onPhaseChange: changePhase,
        }}
      />
      <SimulationChat
        model={{
          bossLocked,
          feedback: session.feedback,
          input: session.input,
          isBusy,
          isStreaming,
          level,
          messages: session.messages,
          phase: session.phase,
          streamState: stream.streamState,
          onCancel: stream.cancel,
          onInputChange: session.setInput,
          onSubmit: submitMessage,
        }}
      />
      {level.crmRequired ? (
        <SimulationCrm
          model={{
            crm: session.crm,
            level,
            levelId: session.levelId,
            phase: session.phase,
            onFieldBlur: blurCrmField,
            onFieldChange: updateCrmField,
            onRestart: restartSession,
          }}
        />
      ) : null}
    </div>
  );
}

async function runSimulationRequest({
  controller,
  crm,
  currentPatience,
  journey,
  levelId,
  message,
  phase,
  sessionId,
  turnId,
  history,
  stream,
}: {
  controller: AbortController;
  crm: CrmState;
  currentPatience?: number;
  journey: UserJourney;
  levelId: GameLevelId;
  message: string;
  phase: GamePhase;
  sessionId: string;
  turnId: string;
  history?: SimulationHistoryMessage[];
  stream: ReturnType<typeof useSimulationStream<FinalPayload>>;
}) {
  try {
    const response = await fetch("/api/simulations/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        message,
        levelId,
        phase,
        sessionId,
        turnId,
        history,
        currentPatience,
        journey,
        crmState: crm,
      }),
    });

    if (!stream.isCurrentController(controller)) return;
    if (!response.ok) {
      stream.failStream(await readResponseError(response));
      return;
    }

    const terminal = await stream.readResponse(response);
    if (!terminal) {
      stream.failStream("A resposta foi interrompida antes da avaliacao final.", "interrupted");
    }
  } catch (error) {
    if (!stream.isCurrentController(controller)) return;
    stream.failStream(
      error instanceof DOMException && error.name === "AbortError"
        ? "Resposta interrompida pelo usuário."
        : "Conexão com a simulação interrompida.",
      "interrupted"
    );
  } finally {
    stream.clearController(controller);
  }
}

async function readResponseError(response: Response) {
  const data = await response.json().catch(() => null);
  return isRecord(data) && typeof data.error === "string"
    ? data.error
    : "Falha ao processar simulação.";
}

function isBossLocked(journey: UserJourney, levelId: GameLevelId, phase: GamePhase) {
  return phase === "boss" && LEVELS[levelId].hasBossFight && !journey.bossFightsUnlocked[levelId];
}

function shouldRecordCrmTelemetry({
  field,
  isBusy,
  lastTelemetry,
  levelId,
  levelRequiresCrm,
  sessionId,
  value,
}: {
  field: keyof CrmState;
  isBusy: boolean;
  lastTelemetry: Record<string, string>;
  levelId: GameLevelId;
  levelRequiresCrm: boolean;
  sessionId: string;
  value: string;
}) {
  if (!levelRequiresCrm || levelId < 4 || isBusy || !sessionId) return false;

  const trimmed = value.trim();
  const previousValue = lastTelemetry[getTelemetryKey(sessionId, field)];
  return !((!trimmed && previousValue === undefined) || previousValue === trimmed);
}

function getTelemetryKey(sessionId: string, field: keyof CrmState) {
  return `${sessionId}:${String(field)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
