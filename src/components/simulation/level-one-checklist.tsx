import { Circle, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { buildLevelOneProgress, criterionView } from "@/helpers/game/level-one-progress";
import { questionsLeftText } from "@/helpers/game/level-two-progress";
import { cn } from "@/lib/utils";
import type { GamePhase } from "@/types/domain";
import type { LevelOneSupport } from "@/types/pedagogy";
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

export function ChecklistItem({ item }: { item: AttemptChecklistItem }) {
  const { Icon, iconClass, stateLabel } = CHECKLIST_STATE_VIEW[item.state];
  const { title, limit } = criterionView(item);
  return (
    <li className="flex min-w-0 items-start gap-2.5">
      <Icon
        aria-hidden="true"
        className={cn("mt-0.5 size-4 shrink-0", iconClass)}
      />
      <div className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
        <span className="text-sm leading-5 font-medium">{title}</span>
        <span className="sr-only">{stateLabel}</span>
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

export function QuestionsLeft({ count }: { count: number | null }) {
  return count === null ? null : (
    <p className="text-sm leading-5 font-medium">{questionsLeftText(count)}</p>
  );
}

export type ChecklistSupportProps = {
  phase: GamePhase;
  support: LevelOneSupport;
  checklist: AttemptChecklistItem[];
  questionsLeft: number | null;
  vagueFactId: string | null;
};

export function ChecklistSupport({
  phase,
  support,
  checklist,
  questionsLeft,
  vagueFactId,
}: ChecklistSupportProps) {
  const progress = buildLevelOneProgress(checklist, vagueFactId);
  return (
    <div>
      {/* The first suggestion of the challenge shows up on its own, so screen readers need a region that was already there. */}
      <div
        aria-live={phase === "boss" ? "polite" : undefined}
        className="flex flex-col gap-3 not-empty:pb-4 max-lg:hidden"
      >
        <QuestionsLeft count={questionsLeft} />
        <SupportStep support={support} progress={progress} />
      </div>
      <ul
        className="flex flex-col gap-4"
        aria-label="Critérios do ICP"
      >
        {checklist.map((item) => (
          <ChecklistItem key={item.id} item={item} />
        ))}
      </ul>
    </div>
  );
}

export function SupportStep({
  support,
  progress,
}: {
  support: LevelOneSupport;
  progress: ReturnType<typeof buildLevelOneProgress> | null;
}) {
  if (support === "ended" || support === "independent") return null;
  if (!progress?.currentStep) return null;
  return (
    <>
      <p className="text-sm leading-5">{progress.currentStep.instruction}</p>
      <p className="text-xs leading-5 text-muted-foreground">
        Ex.: {progress.currentStep.example}
      </p>
    </>
  );
}
