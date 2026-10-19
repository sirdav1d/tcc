"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startSimulationAttemptAction } from "@/actions/simulation";
import type { UserJourney } from "@/types/domain";
import type { AttemptView, StartAttemptRequest } from "@/types/simulation";

export function useStartSimulationAttempt(journey: UserJourney, onStarted: (attempt: AttemptView) => void) {
  const router = useRouter();
  const request = useRef<StartAttemptRequest | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const ready = journey.phase === "simulation" || journey.phase === "boss";
  useEffect(() => {
    const previous = request.current;
    if (previous && (previous.expectedJourneyVersion !== journey.version || previous.phase !== journey.phase)) request.current = null;
    return () => { request.current = null; };
  }, [journey.version, journey.phase]);
  function start() {
    if (!ready || pending) return;
    request.current ??= { requestId: crypto.randomUUID(), expectedJourneyVersion: journey.version, phase: journey.phase as "simulation" | "boss" };
    const submitted = request.current;
    setError("");
    startTransition(async () => {
      try {
        const result = await startSimulationAttemptAction(submitted);
        if (request.current !== submitted) { router.refresh(); return; }
        if (result.ok) onStarted(result.attempt);
        else { request.current = null; setError("Não foi possível iniciar. Atualize a jornada e tente novamente."); router.refresh(); }
      } catch { if (request.current === submitted) setError("Falha de conexão. Tente iniciar novamente."); }
    });
  }
  return { ready, pending, error, start };
}
