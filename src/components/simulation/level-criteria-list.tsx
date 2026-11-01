import type { LevelCriterionRow } from "@/types/domain";

export function LevelCriteriaList({ criteria, label = "Critérios do nível" }: { criteria: LevelCriterionRow[]; label?: string }) {
  return <div role="group" aria-label={label}>
    <dl className="flex flex-col">{criteria.map(({ id, label: term, value }) => <div key={id} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 border-b py-2.5 text-sm last:border-0">
      <dt className="font-semibold">{term}</dt>
      <dd className="leading-relaxed">{Array.isArray(value)
        ? <ul className="flex flex-wrap gap-1.5">{value.map((item, index) => <li key={`${index}-${item}`} className="rounded-full bg-muted px-2.5 py-0.5 text-xs">{item}</li>)}</ul>
        : value}</dd>
    </div>)}</dl>
  </div>;
}
