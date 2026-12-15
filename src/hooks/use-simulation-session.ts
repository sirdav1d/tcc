"use client";

import { useRef, useState } from "react";
import type { UserJourney } from "@/types/domain";
import type { AttemptView, TurnRequest, TurnResult } from "@/types/simulation";
import type { ChatMessage } from "@/types/simulation-ui";

export function useSimulationSession(initialJourney: UserJourney, initialAttempt: AttemptView, initialInput = "") {
  const [authority, setAuthority] = useState({ journey: initialJourney, attempt: initialAttempt });
  const confirmed = useRef(authority);
  const { journey, attempt } = authority;
  const [messages, setMessages] = useState<ChatMessage[]>(initialAttempt.messages);
  const [feedback, setFeedback] = useState(initialFeedback(initialAttempt));
  const [input, setInput] = useState(initialInput);
  const pendingRequest = useRef<TurnRequest | null>(null);
  function prepareRequest(): TurnRequest {
    const previous = pendingRequest.current;
    if (previous && previous.message === input.trim()) return previous;
    const current = confirmed.current.attempt;
    const request = { sessionId: current.id, requestId: crypto.randomUUID(), expectedStateVersion: current.stateVersion, message: input.trim() };
    pendingRequest.current = request;
    return request;
  }
  function showPending(request: TurnRequest) {
    setMessages([...confirmed.current.attempt.messages, { id: request.requestId, role: "user", content: request.message }, { id: "streaming", role: "assistant", content: "" }]);
  }
  function showOpening() {
    setMessages([{ id: "streaming", role: "assistant", content: "" }]);
  }
  function updatePartial(text: string, replace = false) {
    setMessages((current) => current.map((message) => message.id === "streaming"
      ? { ...message, content: replace ? text : message.content + text } : message));
  }
  function hydrate(next: AttemptView, preserveMessages = false) {
    if (!canHydrateAttempt(confirmed.current.attempt, next)) return false;
    confirmed.current = { ...confirmed.current, attempt: next }; setAuthority(confirmed.current);
    if (!preserveMessages) setMessages(next.messages);
    return true;
  }
  function setJourney(next: UserJourney) {
    if (next.version < confirmed.current.journey.version) return;
    confirmed.current = { ...confirmed.current, journey: next }; setAuthority(confirmed.current);
  }
  function acceptAuthority(nextJourney: UserJourney, nextAttempt: AttemptView, preserveMessages = false) {
    if (nextJourney.version < confirmed.current.journey.version || !canHydrateAttempt(confirmed.current.attempt, nextAttempt)) return false;
    confirmed.current = { journey: nextJourney, attempt: nextAttempt }; setAuthority(confirmed.current);
    if (!preserveMessages) setMessages(nextAttempt.messages);
    return true;
  }
  function rejectRequest() { pendingRequest.current = null; }
  function applyResult(result: TurnResult) {
    const request = pendingRequest.current;
    if (!request || result.requestId !== request.requestId || result.attempt.id !== confirmed.current.attempt.id) throw new Error("Resposta de outra tentativa.");
    const accepted = acceptAuthority(result.journey, result.attempt);
    if (accepted) setFeedback(result.evaluation.feedback);
    pendingRequest.current = null;
    setInput((current) => current.trim() === request.message ? "" : current);
    return accepted;
  }
  function restart(next: AttemptView) {
    pendingRequest.current = null; confirmed.current = { ...confirmed.current, attempt: next }; setAuthority(confirmed.current);
    setMessages(next.messages); setFeedback(initialFeedback(next)); setInput("");
  }
  return { attempt, journey, messages, feedback, input, setInput, setFeedback, setJourney, prepareRequest, showPending, showOpening, updatePartial, hydrate, acceptAuthority, rejectRequest, applyResult, restart };
}

function initialFeedback(attempt: AttemptView) {
  if (attempt.status !== "active") return "";
  if (attempt.levelId === 1) return "Confirme o perfil do lead e investigue condições que possam impedir o atendimento antes de decidir.";
  return "Execute o método do nível e conduza a conversa até cumprir os critérios.";
}

function canHydrateAttempt(current: AttemptView, next: AttemptView) {
  return next.id === current.id && next.stateVersion >= current.stateVersion && next.crmVersion >= current.crmVersion;
}
