export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight">
      <span
        aria-hidden="true"
        className="grid size-8 place-items-center rounded-sm bg-primary text-xs font-bold text-primary-foreground"
      >
        SG
      </span>
      {compact ? null : <span>Serious Game SDR</span>}
    </span>
  );
}
