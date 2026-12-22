import Image from "next/image";
import type { ReactNode } from "react";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { SIMULATOR_MODULES } from "@/constants/simulator-modules";
import type { GameLevelId } from "@/types/domain";

// Header of the lesson cards of a level (briefing and warmup), with the illustration of its module.
export function LessonHeader({ levelId, title, meta, description, children }: { levelId: GameLevelId; title: string; meta?: string; description: string; children?: ReactNode }) {
  const illustration = SIMULATOR_MODULES.find((candidate) => candidate.levelId === levelId)?.illustration;
  return (
    <CardHeader>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
          {illustration && <Image src={illustration} alt="" width={64} height={64} className="size-16 shrink-0 object-contain" />}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-baseline gap-x-3">
              {/* The lesson card only styles a direct header title, so this nested title keeps that size here. */}
              <CardTitle className="text-2xl font-semibold"><h2>{title}</h2></CardTitle>
              {meta && <p className="text-xs font-semibold text-muted-foreground">{meta}</p>}
            </div>
            <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{description}</p>
          </div>
        </div>
        {children}
      </div>
    </CardHeader>
  );
}
