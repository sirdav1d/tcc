"use client";

export function PatienceBar({ value }: { value: number }) {
  const clampedValue = Math.max(0, Math.min(100, Math.round(value)));
  const state =
    clampedValue <= 0
      ? { label: "Zerado", color: "bg-destructive" }
      : clampedValue < 30
        ? { label: "Crítico", color: "bg-destructive" }
        : clampedValue < 60
          ? { label: "Alerta", color: "bg-warning" }
          : { label: "Normal", color: "bg-success" };

  return (
    <div className="grid gap-2" data-state={state.label.toLowerCase()}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">Paciência do lead</span>
        <span className="rounded border bg-background px-2 py-0.5 text-xs text-muted-foreground">
          {state.label}
        </span>
        <span className="tabular-nums">{clampedValue}%</span>
      </div>
      <div
        aria-label="Paciência do lead"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={clampedValue}
        className="h-3 overflow-hidden rounded bg-muted"
        role="progressbar"
      >
        <div
          className={`h-full rounded transition-[width] duration-300 ease-out ${state.color}`}
          style={{ width: `${clampedValue}%` }}
        />
      </div>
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
