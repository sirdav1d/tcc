"use client";

import { useRef, useState } from "react";
import type { UserJourney } from "@/types/domain";
import type { LevelOneDecision } from "@/types/pedagogy";
import type { AttemptView, TurnKind, TurnRequest, TurnResult } from "@/types/simulation";
import type { ChatMessage } from "@/types/simulation-ui";

export function useSimulationSession(initialJourney: UserJourney, initialAttempt: AttemptView, initialInput = "") {
  const [authority, setAuthority] = useState({ journey: initialJourney, attempt: initialAttempt });
  const confirmed = useRef(authority);
  const { journey, attempt } = authority;
  const [messages, setMessages] = useState<ChatMessage[]>(initialAttempt.messages);
  const [feedback, setFeedback] = useState(initialFeedback(initialAttempt));
  const [failureCodes, setFailureCodes] = useState<string[]>([]);
  const [vagueFactId, setVagueFactId] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<string[] | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<LevelOneDecision | null>(null);
  const [input, setInput] = useState(initialInput);
  const pendingRequest = useRef<TurnRequest | null>(null);
  const sentInput = useRef<string | null>(null);
  function prepareRequest(message = input, kind: TurnKind = "message"): TurnRequest {
    const text = message.trim();
    const previous = pendingRequest.current;
    if (previous && previous.message === text && (previous.kind ?? "message") === kind) return previous;
    const current = confirmed.current.attempt;
    const request = { sessionId: current.id, requestId: crypto.randomUUID(), expectedStateVersion: current.stateVersion, message: text, kind };
    pendingRequest.current = request;
    return request;
  }
  function showPending(request: TurnRequest) {
    // A diagnosis is not a chat line: the conversation and the field stay as they were.
    if (request.kind === "diagnosis") { sentInput.current = null; return; }
    sentInput.current = input.trim() === request.message ? request.message : null;
    setInput((current) => current.trim() === request.message ? "" : current);
    setMessages([...confirmed.current.attempt.messages, { id: request.requestId, role: "user", content: request.message }, { id: "streaming", role: "assistant", content: "" }]);
  }
  // An unconfirmed message goes back to the field, ahead of whatever the player typed while waiting.
  function restoreInput() {
    const sent = sentInput.current;
    sentInput.current = null;
    if (sent) setInput((current) => current.startsWith(sent) ? current : [sent, current].filter(Boolean).join("\n"));
  }
  function showOpening() {
    setMessages([{ id: "streaming", role: "assistant", content: "" }]);
  }
  function updatePartial(text: string, replace = false) {
    setMessages((current) => current.map((message) => message.id === "streaming"
      ? { ...message, content: replace ? text : message.content + text } : message));
  }
  // Only a turn result brings feedback. An ending adopted any other way must not show what was said about an earlier question.
  function dropStaleFeedback(next: AttemptView) {
    if (next.levelId === 1 && next.status !== "active" && confirmed.current.attempt.status === "active") setFeedback("");
  }
  function hydrate(next: AttemptView, preserveMessages = false) {
    if (!canHydrateAttempt(confirmed.current.attempt, next)) return false;
    dropStaleFeedback(next);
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
    dropStaleFeedback(nextAttempt);
    confirmed.current = { journey: nextJourney, attempt: nextAttempt }; setAuthority(confirmed.current);
    if (!preserveMessages) setMessages(nextAttempt.messages);
    return true;
  }
  function rejectRequest() { pendingRequest.current = null; }
  function applyResult(result: TurnResult) {
    const request = pendingRequest.current;
    if (!request || result.requestId !== request.requestId || result.attempt.id !== confirmed.current.attempt.id) throw new Error("Resposta de outra tentativa.");
    const accepted = acceptAuthority(result.journey, result.attempt);
    if (accepted) {
      setFeedback(result.evaluation.feedback);
      setFailureCodes(result.evaluation.failureCodes ?? []);
      setVagueFactId(result.evaluation.levelOne?.vagueFactId ?? null);
      setIdeas(result.evaluation.levelTwo?.ideas ?? null);
      setDecisionNotice(result.evaluation.levelOne?.earlyDecision ?? null);
    }
    pendingRequest.current = null; sentInput.current = null;
    if (request.kind !== "diagnosis") setInput((current) => current.trim() === request.message ? "" : current);
    return accepted;
  }
  function restart(next: AttemptView) {
    pendingRequest.current = null; confirmed.current = { ...confirmed.current, attempt: next }; setAuthority(confirmed.current);
    setMessages(next.messages); setFeedback(initialFeedback(next)); setFailureCodes([]); setVagueFactId(null); setIdeas(null); setDecisionNotice(null); setInput("");
  }
  return { attempt, journey, messages, feedback, failureCodes, vagueFactId, ideas, decisionNotice, input, setInput, setJourney, prepareRequest, showPending, restoreInput, showOpening, updatePartial, hydrate, acceptAuthority, rejectRequest, applyResult, restart };
}

function initialFeedback(attempt: AttemptView) {
  if (attempt.status !== "active") return "";
  if (attempt.levelId === 1) return "Confirme o perfil do lead e investigue condições que possam impedir o atendimento antes de decidir.";
  // Levels 2 and 3 never show this text during the conversation, and on the result it would be the only, vague, feedback.
  if (attempt.levelId === 2 || attempt.levelId === 3) return "";
  return "Execute o método do nível e conduza a conversa até cumprir os critérios.";
}

function canHydrateAttempt(current: AttemptView, next: AttemptView) {
  return next.id === current.id && next.stateVersion >= current.stateVersion && next.crmVersion >= current.crmVersion;
}
