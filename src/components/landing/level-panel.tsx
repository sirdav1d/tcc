import type { ReactNode } from "react";
import type { LandingLevelPresentation } from "@/types/landing";

type LevelPanelProps = {
  level: LandingLevelPresentation;
  name: string;
  focus: string;
  visual: ReactNode;
};

export function LevelPanel({ level, name, focus, visual }: LevelPanelProps) {
  return (
    <article
      className="landing-level-panel grid items-center border-b px-6 py-16"
      data-level-panel
    >
      <div
        className={`mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-2 ${level.reverse ? "lg:[&>*:first-child]:order-2" : ""}`}
      >
        <div className="max-w-lg">
          <p className="text-sm font-medium text-muted-foreground">
            {String(level.levelId).padStart(2, "0")} · {name}
          </p>
          <h3 className="mt-4 text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            {level.decision}
          </h3>
          <p className="mt-4 text-pretty leading-7 text-muted-foreground">
            {level.context}
          </p>
          <p className="mt-6 border-l border-brass pl-4 text-sm font-medium">{focus}</p>
        </div>
        {visual}
      </div>
    </article>
  );
}
