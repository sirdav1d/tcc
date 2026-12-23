import { Circle, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { criterionView } from "@/helpers/game/level-one-progress";
import { cn } from "@/lib/utils";
import type { AttemptChecklistItem } from "@/types/simulation";

const CHECKLIST_STATE_VIEW: Record<
  AttemptChecklistItem["state"],
  { Icon: LucideIcon; iconClass: string; stateLabel: string }
> = {
  pending: {
    Icon: Circle,
    iconClass: "text-muted-foreground",
    stateLabel: "Pendente",
  },
  answered: {
    Icon: CircleCheck,
    iconClass: "text-muted-foreground",
    stateLabel: "Respondido",
  },
  "verified-ok": {
    Icon: CircleCheck,
    iconClass: "text-success",
    stateLabel: "Atende",
  },
  "verified-blocking": {
    Icon: CircleX,
    iconClass: "text-destructive",
    stateLabel: "Não atende",
  },
};

const DETAIL_CLASS = "text-[13px] leading-5 text-muted-foreground";

export function ChecklistItem({
  item,
  pendingLabel,
}: {
  item: AttemptChecklistItem;
  pendingLabel?: string;
}) {
  const { Icon, iconClass, stateLabel } = CHECKLIST_STATE_VIEW[item.state];
  const { title, limit } = criterionView(item);
  const visibleState = item.state === "pending" ? pendingLabel : undefined;
  return (
    <li className="flex min-w-0 items-start gap-2.5">
      <Icon
        aria-hidden="true"
        className={cn("mt-0.5 size-4 shrink-0", iconClass)}
      />
      <div className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
        <span className="text-sm leading-5 font-medium">{title}</span>
        <span className={visibleState ? DETAIL_CLASS : "sr-only"}>
          {visibleState ?? stateLabel}
        </span>
        {limit && <span className={DETAIL_CLASS}>{limit}</span>}
        {item.answer && (
          <q className={cn("line-clamp-2", DETAIL_CLASS)} title={item.answer}>
            {item.answer}
          </q>
        )}
      </div>
    </li>
  );
}
