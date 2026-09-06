"use client";

import { useTransition } from "react";
import dynamic from "next/dynamic";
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
import { useLevelZeroReview } from "@/hooks/use-level-zero-review";
import type {
  CrmState,
  GameLevelId,
  GamePhase,
  SimulationEvaluation,
  UserRole,
  UserJourney,
} from "@/types/domain";

const LevelZeroWorkspace = dynamic(() =>
  import("@/components/simulation/level-zero-workspace").then((module) => module.LevelZeroWorkspace)
);

type FinalPayload = {
  evaluation: SimulationEvaluation;
  journey: UserJourney;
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
  const session = useSimulationSession(initialJourney);
  const foundations = useLevelZeroReview();
  const [isPending, startTransition] = useTransition();
  const stream = useSimulationStream<FinalPayload>({
    onError: (message, _status, aiUsage) => {
      session.setFeedback(message);
      session.removeStreamingMessage();
      if (aiUsage) session.clearSessionId();
    },
    onFinal: (payload) => {
      session.completeStreamingMessage(payload.evaluation.leadReplyText);
      session.setPatience(payload.evaluation.currentPatience);
      session.setFeedback(payload.evaluation.feedback);
      session.applyJourney(payload.journey);
      session.clearSessionId();
      session.setInput("");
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
    session.appendUserMessage(message);
    const controller = stream.start();
    startTransition(() =>
      runSimulationRequest({
        controller,
        crm: session.crm,
        currentPatience: session.patience,
        journey: session.journey,
        levelId: session.levelId,
        message,
        phase: session.phase,
        sessionId: activeSessionId,
        stream,
      })
    );
  }

  function startLevelAttempt(nextJourney: UserJourney) {
    stream.cancel();
    const nextLevel = LEVELS[nextJourney.currentLevel];
    session.startNewAttempt(
      nextJourney,
      `Nova tentativa iniciada em ${nextLevel.title}. Revise o briefing antes de conversar.`
    );
  }

  function changeLevel(nextLevelId: GameLevelId) {
    if (isBusy) return;
    if (nextLevelId === 0) {
      foundations.open();
      return;
    }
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
      session.setPhase(nextPhase);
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

      session.applyJourney(result.journey);
      session.setFeedback(`Fase atualizada para ${getPhaseLabel(nextPhase)}.`);
    });
  }

  function updateCrmField(field: keyof CrmState, value: string) {
    session.setCrm((current) => ({ ...current, [field]: value }));
  }

  function blurCrmField(field: keyof CrmState, value: string) {
    const nextCrm = { ...session.crm, [field]: value };
    if (!shouldRecordCrmTelemetry({
      field,
      isBusy,
      lastTelemetry: session.lastCrmTelemetry,
      levelId: session.levelId,
      levelRequiresCrm: level.crmRequired,
      sessionId: session.sessionId,
      value,
    })) return;

    startTransition(async () => {
      const result = await recordCrmFieldAction({
        sessionId: session.sessionId,
        levelId: session.levelId,
        phase: session.phase,
        currentPatience: session.patience,
        field,
        valueLength: value.trim().length,
        crmState: nextCrm,
      });

      if (!result.ok) {
        session.setFeedback(result.error);
        return;
      }

      session.setLastCrmTelemetry((current) => ({
        ...current,
        [getTelemetryKey(session.sessionId, field)]: value.trim(),
      }));
    });
  }

  function restartSession() {
    stream.cancel();
    session.restartSession();
  }

  return (
    <div
      className={
        level.crmRequired
          ? "grid gap-5 xl:grid-cols-[280px_1fr_340px]"
          : "grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]"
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
      {foundations.isOpen ? (
        <LevelZeroWorkspace onComplete={foundations.close} onExitReview={foundations.close} />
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
  stream,
}: {
  controller: AbortController;
  crm: CrmState;
  currentPatience: number;
  journey: UserJourney;
  levelId: GameLevelId;
  message: string;
  phase: GamePhase;
  sessionId: string;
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
        currentPatience,
        journey,
        crmState: crm,
      }),
    });

    if (!response.ok) {
      stream.failStream(await readResponseError(response));
      return;
    }

    const terminal = await stream.readResponse(response);
    if (!terminal) {
      stream.failStream("A resposta foi interrompida antes da avaliacao final.", "interrupted");
    }
  } catch (error) {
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
