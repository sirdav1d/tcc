import type { LevelCriterionRow } from "@/types/domain";

export function LevelCriteriaList({ criteria, label }: { criteria: LevelCriterionRow[]; label: string }) {
  return <div role="group" aria-label={label}>
    <dl className="flex flex-wrap gap-x-8 gap-y-2">{criteria.map(({ id, label: term, value }) => <div key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <dt className="text-muted-foreground">{term}</dt>
      <dd>{Array.isArray(value)
        ? <ul className="flex flex-wrap gap-1.5">{value.map((item, index) => <li key={`${index}-${item}`} className="rounded-full bg-muted px-2.5 py-0.5 text-xs">{item}</li>)}</ul>
        : value}</dd>
    </div>)}</dl>
  </div>;
}
