import type { ReactNode } from "react";
import { ClosingVisual } from "@/components/landing/level-visuals/closing-visual";
import { FundamentalsVisual } from "@/components/landing/level-visuals/fundamentals-visual";
import { LabyrinthVisual } from "@/components/landing/level-visuals/labyrinth-visual";
import { ObjectionShieldVisual } from "@/components/landing/level-visuals/objection-shield-visual";
import { PainMapVisual } from "@/components/landing/level-visuals/pain-map-visual";
import { QualificationVisual } from "@/components/landing/level-visuals/qualification-visual";
import { LevelPanel } from "@/components/landing/level-panel";
import { LANDING_LEVELS } from "@/constants/landing";
import { LEVELS } from "@/constants/levels";
import type { LandingVisualKey } from "@/types/landing";

const VISUALS = {
  fundamentals: <FundamentalsVisual />,
  qualification: <QualificationVisual />,
  "pain-map": <PainMapVisual />,
  "objection-shield": <ObjectionShieldVisual />,
  labyrinth: <LabyrinthVisual />,
  closing: <ClosingVisual />,
} satisfies Record<LandingVisualKey, ReactNode>;

export function LevelJourney() {
  return (
    <section className="page-container pb-16 lg:pb-20" id="trilha">
      <div className="mb-8">
        <div className="mx-auto max-w-7xl">
          <h2 className="section-title max-w-3xl">
            A dificuldade cresce junto com a habilidade.
          </h2>
        </div>
      </div>
      {LANDING_LEVELS.map((presentation) => {
        const domain = LEVELS[presentation.levelId];
        return (
          <LevelPanel
            focus={domain.focus}
            key={presentation.levelId}
            level={presentation}
            name={domain.title.replace(/^Nível \d: /, "")}
            visual={VISUALS[presentation.visual]}
          />
        );
      })}
    </section>
  );
}
