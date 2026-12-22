import { Circle, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AttemptChecklistItem } from "@/types/simulation";

// `condensed` labels truncate to one line in the default mode; the others wrap.
// `indentClass` aligns the lead's quote with the label text after the icon and its gap.
type ChecklistStateView = { Icon: LucideIcon; iconClass: string; condensed: boolean; indentClass: string; labelClass: string; stateLabel: string; stateLabelClass: string };

const VISIBLE_STATE_LABEL_CLASS = "shrink-0 text-xs leading-5 text-muted-foreground";

const CHECKLIST_STATE_VIEW: Record<AttemptChecklistItem["state"], ChecklistStateView> = {
  pending: { Icon: Circle, iconClass: "mt-0.5 size-4 text-muted-foreground", condensed: false, indentClass: "pl-6.5", labelClass: "text-sm leading-5", stateLabel: "Pendente", stateLabelClass: "sr-only" },
  answered: { Icon: CircleCheck, iconClass: "mt-[3px] size-3.5 text-muted-foreground", condensed: true, indentClass: "pl-6", labelClass: "text-xs leading-5 text-muted-foreground", stateLabel: "Respondido", stateLabelClass: "sr-only" },
  "verified-ok": { Icon: CircleCheck, iconClass: "mt-[3px] size-3.5 text-success", condensed: true, indentClass: "pl-6", labelClass: "text-xs leading-5 text-muted-foreground", stateLabel: "Atende", stateLabelClass: "sr-only" },
  "verified-blocking": { Icon: CircleX, iconClass: "mt-0.5 size-4 text-destructive", condensed: false, indentClass: "pl-6.5", labelClass: "text-sm leading-5", stateLabel: "Não atende", stateLabelClass: VISIBLE_STATE_LABEL_CLASS },
};

// A red flag names a problem ("Orçamento abaixo de R$ 800"), so its result says whether the problem exists, always in sight.
const RED_FLAG_STATE_VIEW: Partial<Record<AttemptChecklistItem["state"], Pick<ChecklistStateView, "stateLabel" | "stateLabelClass">>> = {
  "verified-ok": { stateLabel: "Não se aplica", stateLabelClass: VISIBLE_STATE_LABEL_CLASS },
  "verified-blocking": { stateLabel: "Impede o atendimento", stateLabelClass: VISIBLE_STATE_LABEL_CLASS },
};

function viewFor(item: AttemptChecklistItem): ChecklistStateView {
  const view = CHECKLIST_STATE_VIEW[item.state];
  return item.id.startsWith("red-flag:") ? { ...view, ...RED_FLAG_STATE_VIEW[item.state] } : view;
}

export function ChecklistItem({ item, expanded = false, pendingLabel }: { item: AttemptChecklistItem; expanded?: boolean; pendingLabel?: string }) {
  const { Icon, iconClass, condensed, indentClass, labelClass, stateLabel, stateLabelClass } = viewFor(item);
  const labelOverflow = expanded ? "break-words" : condensed ? "truncate" : undefined;
  return <li className="flex flex-wrap items-start gap-x-2.5">
    <Icon aria-hidden="true" className={iconClass} />
    <span className={cn("min-w-0 flex-1", labelClass, labelOverflow)} title={condensed ? item.label : undefined}>{item.label}</span>
    <span className={expanded ? VISIBLE_STATE_LABEL_CLASS : stateLabelClass}>{item.state === "pending" && pendingLabel ? pendingLabel : stateLabel}</span>
    {item.answer && <span className={cn("basis-full text-xs leading-5 text-muted-foreground", indentClass, expanded ? "break-words" : "truncate")} title={item.answer}>{item.answer}</span>}
  </li>;
}
