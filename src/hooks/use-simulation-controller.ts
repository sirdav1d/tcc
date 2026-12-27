"use client";

import { useEffect, useRef, useState } from "react";
import {
  SIMULATION_CRM_FAILURE_MESSAGE,
  SIMULATION_OPENING_FAILURE_MESSAGE,
  SIMULATION_STREAM_FAILURE_MESSAGE,
  SIMULATION_UNSENT_REPORT_MESSAGE,
} from "@/constants/simulation";
import {
  restartSimulationAttemptAction,
  syncSimulationClockAction,
} from "@/actions/simulation";
import {
  requestSimulationOpening,
  sendSimulationTurn,
} from "@/lib/simulation/http-client";
import { isCrmClosed } from "@/helpers/game/crm-events";
import { needsLeadOpening } from "@/helpers/game/scenarios";
import { simulationTurnRejectionSchema } from "@/lib/validation/simulation";
import { aiUsageErrorPayloadSchema } from "@/lib/validation/ai-usage";
import { useSimulationSession } from "@/hooks/use-simulation-session";
import { useSimulationStream } from "@/hooks/use-simulation-stream";
import { useCrmSync } from "@/hooks/use-crm-sync";
import type { UserJourney } from "@/types/domain";
import type { ArchivedCrmDraft } from "@/types/simulation-ui";
import type { AttemptView, TurnKind } from "@/types/simulation";

export function useSimulationController(
  initialJourney: UserJourney,
  initialAttempt: AttemptView,
  preserveDraft: (draft: ArchivedCrmDraft) => void,
  onJourneyChanged: (journey: UserJourney) => void,
) {
  const session = useSimulationSession(initialJourney, initialAttempt);
  const crm = useCrmSync(initialAttempt);
  const submitting = useRef(false);
  const conflicted = useRef(false);
  const [pending, setPending] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [opening, setOpening] = useState<{
    sessionId: string;
    name: string;
  } | null>(null);
  function hydrate(attempt: AttemptView | null) {
    if (!attempt) return;
    if (session.hydrate(attempt)) crm.hydrate(attempt);
  }
  function receiveAuthority(journey: UserJourney, attempt: AttemptView) {
    if (
      !session.acceptAuthority(
        journey,
        attempt,
        attempt.stateVersion === session.attempt.stateVersion,
      )
    )
      return false;
    crm.hydrate(attempt);
    return true;
  }
  function rejectTurn(attempt: AttemptView | null) {
    conflicted.current = true;
    session.rejectRequest();
    hydrate(attempt);
  }
  const stream = useSimulationStream({
    onToken: (text) => session.updatePartial(text),
    onReplace: (text) => session.updatePartial(text, true),
    onConflict: rejectTurn,
    onLead: (name) => setOpening({ sessionId: session.attempt.id, name }),
    onOpened: hydrate,
    onFinal: (result) => {
      if (session.applyResult(result)) crm.hydrate(result.attempt);
    },
  });
  async function httpFailure(response: Response) {
    const data = await response.json().catch(() => ({}));
    const rejection = simulationTurnRejectionSchema.safeParse(data);
    if (rejection.success)
      rejectTurn(rejection.data.attempt as AttemptView | null);
    const quota = aiUsageErrorPayloadSchema.safeParse(data.aiUsage);
    stream.failStream(
      typeof data.error === "string"
        ? data.error
        : SIMULATION_STREAM_FAILURE_MESSAGE,
      "error",
      quota.success ? quota.data : undefined,
    );
  }
  async function consumeStream(response: Response) {
    if (!response.ok) {
      await httpFailure(response);
      return;
    }
    if (!(await stream.readResponse(response)))
      stream.failStream(
        "A resposta do lead parou no meio. Atualize a conversa para continuar.",
        "interrupted",
      );
  }
  // The server judges with the CRM it has, so an edit goes before the turn. A closed CRM takes none, and must not hold the turn.
  async function saveCrm() {
    if (isCrmClosed(session.attempt)) return true;
    try {
      await crm.flush();
      return true;
    } catch {
      stream.failStream(SIMULATION_CRM_FAILURE_MESSAGE);
      return false;
    }
  }
  async function submitTurn(message: string, kind: TurnKind) {
    if (
      submitting.current ||
      !message.trim() ||
      session.attempt.status !== "active"
    )
      return;
    submitting.current = true;
    setPending(true);
    const controller = stream.start();
    try {
      if (!(await saveCrm())) return;
      controller.signal.throwIfAborted();
      const request = session.prepareRequest(message, kind);
      session.showPending(request);
      const response = await sendSimulationTurn(request, controller.signal);
      await consumeStream(response);
    } catch {
      stream.failStream(
        "Não conseguimos confirmar o envio. Sua mensagem foi salva: atualize a conversa antes de enviar de novo.",
        "interrupted",
      );
    } finally {
      session.restoreInput();
      stream.clearController(controller);
      submitting.current = false;
      setPending(false);
    }
  }
  function submitMessage(message = session.input) {
    return submitTurn(message, "message");
  }
  function submitDiagnosis(text: string) {
    return submitTurn(text, "diagnosis");
  }
  // The turn of a button that takes the place of the field. A conflict here means an earlier click was already stored: the attempt
  // moved on, or ended, without this page.
  async function submitGate(kind: Exclude<TurnKind, "message">, message: string) {
    conflicted.current = false;
    await submitTurn(message, kind);
    if (conflicted.current) await synchronize();
  }
  // The CRM is judged with the report, so it stays as it was when the report left.
  async function submitReport(text: string) {
    setReporting(true);
    await submitGate("diagnosis", text);
    setReporting(false);
    // The drawer now shows what happened to the report of another tab, which is not an answer to this one.
    if (conflicted.current) stream.failStream(SIMULATION_UNSENT_REPORT_MESSAGE);
  }
  async function openConversation() {
    if (submitting.current || !needsLeadOpening(session.attempt)) return;
    submitting.current = true;
    setPending(true);
    const controller = stream.start();
    session.showOpening();
    try {
      const response = await requestSimulationOpening(
        session.attempt.id,
        controller.signal,
      );
      await consumeStream(response);
    } catch {
      stream.failStream(SIMULATION_OPENING_FAILURE_MESSAGE, "interrupted");
      session.hydrate(session.attempt);
    } finally {
      stream.clearController(controller);
      submitting.current = false;
      setPending(false);
    }
  }
  // Deferred so the StrictMode double effect cancels the first timer instead of sending twice.
  useEffect(() => {
    if (!needsLeadOpening(session.attempt)) return;
    const timer = setTimeout(() => void openConversation(), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one opening per attempt id; openConversation reads the current attempt.
  }, [session.attempt.id]);
  async function synchronize() {
    if (needsLeadOpening(session.attempt)) return openConversation();
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      const result = await syncSimulationClockAction({
        sessionId: session.attempt.id,
      });
      if (result.ok) {
        stream.reset();
        if (
          result.attempt.status !== "active" ||
          result.attempt.levelId !== result.journey.currentLevel ||
          result.attempt.phase !== result.journey.phase
        )
          preserveDraft(crm.getDraft());
        // Keep terminal authority in the arena until its result is acknowledged.
        if (
          receiveAuthority(result.journey, result.attempt) &&
          result.attempt.status === "active"
        )
          onJourneyChanged(result.journey);
      } else stream.failStream("Não foi possível atualizar a conversa.");
    } catch {
      stream.failStream("Falha de conexão ao atualizar a conversa.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  async function prepareDeparture() {
    if (isCrmClosed(session.attempt)) preserveDraft(crm.getDraft());
    else await crm.flush();
  }
  async function restart() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      await prepareDeparture();
      const result = await restartSimulationAttemptAction({
        requestId: crypto.randomUUID(),
        sessionId: session.attempt.id,
        expectedJourneyVersion: session.journey.version,
        expectedStateVersion: session.attempt.stateVersion,
        phase: session.attempt.phase,
      });
      if (result.ok) {
        stream.reset();
        session.restart(result.attempt);
        crm.hydrate(result.attempt);
      } else
        stream.failStream("Não foi possível reiniciar. Atualize a conversa.");
    } catch {
      stream.failStream("Salve ou resolva o CRM antes de reiniciar.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return {
    session,
    crm,
    stream,
    pending,
    reporting,
    lead:
      session.attempt.lead ??
      (opening?.sessionId === session.attempt.id
        ? { name: opening.name, role: null, disc: null }
        : null),
    openConversation,
    submitMessage,
    submitDiagnosis,
    submitGate,
    submitReport,
    synchronize,
    restart,
    prepareDeparture,
    receiveAuthority,
  };
}
