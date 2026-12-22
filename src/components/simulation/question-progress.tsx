import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// Position in a set of questions answered one at a time; `unit` is what each one is called, such as "Questão".
export function QuestionProgress({ unit, label, current, items }: { unit: string; label: string; current: number; items: Array<{ id: string; resolved: boolean }> }) {
  return <div>
    {/* The numbered steps already show the position; the sentence only announces it to screen readers. */}
    <p aria-live="polite" className="sr-only">{unit} {current + 1} de {items.length}</p>
    <ol aria-label={label} className="flex gap-2">{items.map(({ id, resolved }, index) => {
      const isCurrent = index === current;
      const isDone = resolved && !isCurrent;
      return <li key={id} aria-current={isCurrent ? "step" : undefined} className={cn("flex size-7 items-center justify-center rounded-full border text-xs", isCurrent ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground", isDone && "border-success")}>
        {isDone ? <Check aria-hidden="true" className="size-4 text-success" /> : <span aria-hidden="true">{index + 1}</span>}<span className="sr-only">{unit} {index + 1}: {isCurrent ? "atual" : resolved ? "concluída" : "pendente"}</span>
      </li>;
    })}</ol>
  </div>;
}
