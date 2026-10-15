"use client";

import { useEffect, useRef, useState, type SetStateAction } from "react";
import { INITIAL_LEAD_PATIENCE, DEMO_JOURNEY_STORAGE_KEY } from "@/constants/game";
import type { CrmState, GameLevelId, GamePhase, UserJourney } from "@/types/domain";
import type { ChatMessage } from "@/types/simulation-ui";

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

const introMessage: ChatMessage = {
  id: "intro",
  role: "assistant",
  content:
    "Olá. Pode começar — quero entender se esta conversa faz sentido para o meu contexto.",
};

export function useSimulationSession(initialJourney: UserJourney, demoMode = false) {
  const initialArenaJourney = normalizeArenaJourney(initialJourney);
  const sessionIdRef = useRef<string | null>(null);
  const [journey, setJourney] = useState<UserJourney>(initialArenaJourney);
  const [levelId, setLevelId] = useState<GameLevelId>(initialArenaJourney.currentLevel);
  const [phase, setPhase] = useState<GamePhase>(initialArenaJourney.phase);
  const [crm, setCrmState] = useState<CrmState>(initialCrm);
  const [lastCrmTelemetry, setLastCrmTelemetry] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("Execute o método do nível e preserve a paciência do lead.");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([introMessage]);
  const [patience, setPatience] = useState(INITIAL_LEAD_PATIENCE);
  const [sessionId, setSessionId] = useState("");
  const crmRef = useRef(crm);
  const journeyRef = useRef(initialArenaJourney);

  useEffect(() => {
    if (!demoMode) return;
    try { sessionStorage.setItem(DEMO_JOURNEY_STORAGE_KEY, JSON.stringify(journey)); }
    catch { /* In-memory demo remains usable when storage is unavailable. */ }
  }, [demoMode, journey]);

  function setCrm(update: SetStateAction<CrmState>) {
    const next = typeof update === "function" ? update(crmRef.current) : update;
    crmRef.current = next;
    setCrmState(next);
  }

  function getCurrentCrm() { return crmRef.current; }
  function getCurrentJourney() { return journeyRef.current; }


  function getOrCreateSessionId() {
    if (!sessionIdRef.current) {
      sessionIdRef.current = crypto.randomUUID();
      setSessionId(sessionIdRef.current);
    }

    return sessionIdRef.current;
  }

  function clearSessionId() {
    sessionIdRef.current = null;
    setSessionId("");
  }

  function appendUserMessage(content: string) {
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content },
      { id: "streaming", role: "assistant", content: "" },
    ]);
  }

  function appendStreamingToken(text: string) {
    setMessages((current) => updateStreamingMessage(current, (content) => content + text));
  }

  function replaceStreamingMessage(text: string) {
    setMessages((current) => updateStreamingMessage(current, () => text));
  }

  function completeStreamingMessage(text: string) {
    setMessages((current) =>
      current.map((message) =>
        message.id === "streaming"
          ? { ...message, id: crypto.randomUUID(), content: text }
          : message
      )
    );
  }

  function removeStreamingMessage() {
    setMessages((current) => current.filter((message) => message.id !== "streaming"));
  }

  function resetAttempt(nextJourney: UserJourney, nextFeedback: string) {
    const arenaJourney = normalizeArenaJourney(nextJourney);
    const nextSessionId = crypto.randomUUID();

    sessionIdRef.current = nextSessionId;
    setSessionId(nextSessionId);
    journeyRef.current = arenaJourney;
    setJourney(arenaJourney);
    setLevelId(arenaJourney.currentLevel);
    setPhase(arenaJourney.phase);
    setCrm({ ...initialCrm });
    setLastCrmTelemetry({});
    setFeedback(nextFeedback);
    setInput("");
    setMessages([introMessage]);
    setPatience(INITIAL_LEAD_PATIENCE);
  }

  function restartSession() {
    resetAttempt(journey, "Sessão reiniciada. Retome o método do nível.");
  }

  function startNewAttempt(nextJourney: UserJourney, nextFeedback: string) {
    resetAttempt(nextJourney, nextFeedback);
  }

  function applyJourney(nextJourney: UserJourney) {
    const arenaJourney = normalizeArenaJourney(nextJourney);
    journeyRef.current = arenaJourney;
    setJourney(arenaJourney);
    setLevelId(arenaJourney.currentLevel);
    setPhase(arenaJourney.phase);
  }

  return {
    appendStreamingToken,
    appendUserMessage,
    applyJourney,
    clearSessionId,
    completeStreamingMessage,
    crm,
    feedback,
    getOrCreateSessionId,
    getCurrentCrm,
    getCurrentJourney,
    input,
    journey,
    lastCrmTelemetry,
    levelId,
    messages,
    patience,
    phase,
    removeStreamingMessage,
    replaceStreamingMessage,
    restartSession,
    sessionId,
    setCrm,
    setFeedback,
    setInput,
    setLastCrmTelemetry,
    setLevelId,
    setPatience,
    setPhase,
    startNewAttempt,
  };
}

function normalizeArenaJourney(journey: UserJourney): UserJourney {
  return journey.currentLevel === 0
    ? { ...journey, currentLevel: 1, phase: "briefing" }
    : journey;
}

function updateStreamingMessage(
  messages: ChatMessage[],
  updateContent: (content: string) => string
) {
  return messages.map((message) =>
    message.id === "streaming"
      ? { ...message, content: updateContent(message.content) }
      : message
  );
}
