"use client";

import { useState } from "react";
import { diagnosisDrawerTransition } from "@/helpers/game/level-two-progress";
import type { ConversationMoment } from "@/types/pedagogy";

// The game decides when the diagnosis opens: when the conversation is released or ends. The player decides when it closes.
export function useDiagnosisDrawer(moment: ConversationMoment | null) {
  const [open, setOpen] = useState(moment === "closed");
  const [tracked, setTracked] = useState(moment);
  if (tracked !== moment) {
    setTracked(moment);
    const next = tracked && moment ? diagnosisDrawerTransition(tracked, moment) : null;
    if (next !== null) setOpen(next);
  }
  return [open, setOpen] as const;
}
