import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { LevelZeroBriefing } from "@/types/level-zero";

export function CaseBriefing({ briefing, id, variant = "dialog" }: {
  briefing: LevelZeroBriefing;
  id: string;
  variant?: "page" | "dialog";
}) {
  let highlightOrder = 0;
  return <div data-testid="crm-briefing" className={cn(
    "flex flex-col gap-3 text-sm leading-6 wrap-anywhere",
    variant === "page" && "text-muted-foreground lg:gap-[clamp(12px,calc(4svh-20px),24px)] lg:text-[clamp(13px,calc(2svh-2px),18px)] lg:leading-normal",
  )}>
    {briefing.map((paragraph, index) => <p key={index}>
      {paragraph.map((segment) => typeof segment === "string"
        ? segment
        : <span key={segment.field} data-field={segment.field} id={`${id}-brief-${segment.field}`}>
          {segment.parts.map((part, partIndex) => typeof part === "string"
            ? part
            : <mark key={partIndex} className="brief-highlight" style={{ "--brief-highlight-order": highlightOrder++ } as CSSProperties}>{part.highlight}</mark>)}
        </span>)}
    </p>)}
  </div>;
}
