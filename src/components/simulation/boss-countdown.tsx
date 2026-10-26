"use client";

import { Clock3 } from "lucide-react";
import { BOSS_TIME_ANNOUNCEMENTS_MS, BOSS_TIME_WARNING_MS } from "@/constants/game";

const MS_PER_SECOND = 1_000;
const MS_PER_MINUTE = 60_000;
const SECONDS_PER_MINUTE = 60;
const minuteFormat = new Intl.NumberFormat("pt-BR", { style: "unit", unit: "minute", unitDisplay: "long" });
const secondFormat = new Intl.NumberFormat("pt-BR", { style: "unit", unit: "second", unitDisplay: "long" });

function formatClock(remainingMs: number) {
  const totalSeconds = Math.ceil(remainingMs / MS_PER_SECOND);
  const minutes = String(Math.floor(totalSeconds / SECONDS_PER_MINUTE)).padStart(2, "0");
  const seconds = String(totalSeconds % SECONDS_PER_MINUTE).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function formatThreshold(thresholdMs: number) {
  return thresholdMs % MS_PER_MINUTE === 0
    ? minuteFormat.format(thresholdMs / MS_PER_MINUTE)
    : secondFormat.format(thresholdMs / MS_PER_SECOND);
}

// Only the last threshold already crossed is announced, so the text changes once per threshold.
function announcementFor(remainingMs: number) {
  const crossed = BOSS_TIME_ANNOUNCEMENTS_MS.findLast((thresholdMs) => remainingMs <= thresholdMs);
  return crossed === undefined ? "" : `Tempo restante: ${formatThreshold(crossed)}.`;
}

export function BossCountdown({ remainingMs }: { remainingMs: number }) {
  const lastMinute = remainingMs <= BOSS_TIME_WARNING_MS;
  return <div className="flex items-center gap-1.5 text-sm tabular-nums">
    <Clock3 aria-hidden="true" className={lastMinute ? "size-4 text-warning" : "size-4 text-muted-foreground"} />
    <span role="timer" aria-label="Tempo restante do desafio">{formatClock(remainingMs)}</span>
    <span role="status" aria-live="polite" className="sr-only">{announcementFor(remainingMs)}</span>
  </div>;
}
