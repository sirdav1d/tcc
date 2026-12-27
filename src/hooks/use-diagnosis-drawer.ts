"use client";

import { useEffect, useState } from "react";
import { DIAGNOSIS_DRAWER_DELAY_MS } from "@/constants/simulation";
import { diagnosisDrawerTransition } from "@/helpers/game/level-two-progress";
import type { ConversationMoment } from "@/types/pedagogy";

// The game decides when the diagnosis opens: a moment after the conversation is released or ends, so the lead's last message is read first.
// The player decides when it closes. While the conversation is still open, whoever starts another message keeps the field.
export function useDiagnosisDrawer(moment: ConversationMoment | null, typing = false) {
  const [open, setOpen] = useState(moment === "closed");
  const [waiting, setWaiting] = useState(false);
  const [tracked, setTracked] = useState(moment);
  if (tracked !== moment) {
    setTracked(moment);
    const next = tracked && moment ? diagnosisDrawerTransition(tracked, moment) : null;
    if (next !== null) setWaiting(next && !open);
    if (next === false) setOpen(false);
  }
  if (waiting && typing && moment === "ready") setWaiting(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => {
      setWaiting(false);
      setOpen(true);
    }, DIAGNOSIS_DRAWER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);
  return { open, setOpen, waiting };
}
