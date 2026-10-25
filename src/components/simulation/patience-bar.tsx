"use client";

import { Progress } from "@/components/ui/progress";

export function PatienceBar({ value, compact = false }: { value: number; compact?: boolean }) {
  const clampedValue = Math.max(0, Math.min(100, Math.round(value)));
  const state =
    clampedValue <= 0
      ? { label: "Zerado" }
      : clampedValue < 30
        ? { label: "Crítico" }
        : clampedValue < 60
          ? { label: "Alerta" }
          : { label: "Normal" };

  return (
    <div className="grid gap-2" data-state={state.label.toLowerCase()}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className={compact ? "text-xs" : "font-medium"}>{compact ? "Paciência" : "Paciência do lead"}</span>
        {!compact && <span className="rounded border bg-background px-2 py-0.5 text-xs text-muted-foreground">
          {state.label}
        </span>}
        <span className="text-xs tabular-nums">{clampedValue}{compact ? "/100" : "%"}</span>
      </div>
      <Progress
        aria-label="Paciência do lead"
        value={clampedValue}
        tone="primary"
      />
      <span
        aria-label="Estado da paciência"
        aria-live="polite"
        className="sr-only"
        role="status"
      >
        {clampedValue === 0 ? "A paciência do lead acabou." : ""}
      </span>
    </div>
  );
}
