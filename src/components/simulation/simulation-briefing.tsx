import { ArrowRight, Circle, CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";
import { LessonHeader } from "@/components/simulation/lesson-header";
import { LevelCriteriaList } from "@/components/simulation/level-criteria-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { ARENA_LEVEL_COUNT } from "@/constants/levels";
import { SIMULATOR_MODULES } from "@/constants/simulator-modules";
import { useLevelTwoMaterial, type LevelTwoMaterialState } from "@/hooks/use-level-two-material";
import { cn } from "@/lib/utils";
import type {
  LevelBriefing,
  LevelCriterionRow,
  LevelDefinition,
  LevelOneFit,
} from "@/types/domain";

type SimulationBriefingProps = {
  level: LevelDefinition;
  criteria: string[];
  fit: LevelOneFit | null;
  companyContext: LevelCriterionRow[];
  notice?: ReactNode;
  pending?: boolean;
  onAdvance?: () => void;
  backAction?: ReactNode;
};

const MISSION_LABEL = "Sua missão";
const COMPANY_CONTEXT_LABEL = "Contexto da empresa";
const COMPANY_EXAMPLE_LABEL = "Exemplo com a sua empresa";
// Longer lists of goals split into two columns, so every level keeps a card of similar height.
const SINGLE_COLUMN_GOALS = 4;

export function SimulationBriefing({
  level,
  criteria,
  fit,
  companyContext,
  notice,
  pending,
  onAdvance,
  backAction,
}: SimulationBriefingProps) {
  // Hooks run before the early return. Only level two has an example from the company material.
  const material = useLevelTwoMaterial(level.id === 2);
  if (!level.briefing) return null;
  const { steps, concepts } = level.briefing;
  return (
    <section aria-label="Briefing do nível" className="flex min-w-0 flex-col">
      {/* The card grows with its content: a longer briefing scrolls with the page, never inside the card. */}
      <Card
        variant="lesson"
        className="h-auto min-h-(--simulation-panel-height)"
      >
        <BriefingHeader level={level} />
        <CardContent>
          <div className="flex flex-1 flex-col gap-4 px-(--card-spacing) pb-3">
            {/* Two columns use the width on desktop so the briefing fits without scrolling; tall screens get larger text and spacing. */}
            <div className="grid gap-x-16 gap-y-6 lg:grid-cols-2">
              <div className="flex flex-col gap-6">
                <BriefingBlock label={MISSION_LABEL}>
                  <BriefingSteps steps={steps} />
                </BriefingBlock>
                <LevelTwoExample material={material} />
              </div>
              <div className="flex flex-col gap-6">
                {notice}
                {fit && <LeadFit fit={fit} />}
                {criteria.length > 0 && (
                  <ConversationGoals
                    goals={criteria}
                    companyContext={companyContext}
                  />
                )}
              </div>
            </div>
            <BriefingConcepts concepts={concepts} />
          </div>
        </CardContent>
        {onAdvance && (
          <CardFooter className="flex-wrap border-0">
            {backAction ?? (
              <p className="text-xs text-muted-foreground">
                Etapa 1 de 4 · Leia o caso antes de praticar.
              </p>
            )}
            <Button className="ml-auto" disabled={pending} onClick={onAdvance}>
              Avançar
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardFooter>
        )}
      </Card>
    </section>
  );
}

function LevelTwoExample({ material }: { material: LevelTwoMaterialState }) {
  if (material.status === "idle") return null;
  if (material.status === "loading") {
    return (
      <Alert>
        <AlertDescription>Estamos preparando um exemplo com o contexto da sua empresa. O método acima vale enquanto isso.</AlertDescription>
      </Alert>
    );
  }
  const { example } = material.view;
  return (
    <BriefingBlock label={COMPANY_EXAMPLE_LABEL}>
      <div className="flex flex-col gap-2 text-sm leading-6">
        <p>O lead diz: “{example.opening}”</p>
        <p><span className="font-medium">Pergunta que investiga:</span> “{example.investigatingQuestion}”</p>
        <p><span className="font-medium">Oferta apressada:</span> “{example.rushedOffer}”</p>
      </div>
    </BriefingBlock>
  );
}

function BriefingHeader({ level }: { level: LevelDefinition }) {
  const title = SIMULATOR_MODULES.find(
    (candidate) => candidate.levelId === level.id,
  )?.title;
  return (
    <LessonHeader
      levelId={level.id}
      title={title ?? level.title}
      meta={`Módulo ${level.id} de ${ARENA_LEVEL_COUNT}`}
      description={level.purpose}
    />
  );
}

function BriefingBlock({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold">{label}</h3>
      {children}
    </div>
  );
}

function BriefingSteps({
  steps,
}: {
  steps: LevelBriefing["steps"];
}) {
  return (
    <ol
      aria-label={MISSION_LABEL}
      className="flex flex-col gap-4 lg:[@media(min-height:880px)]:gap-9"
    >
      {steps.map(({ title, description }, index) => (
        <li key={title} className="flex gap-4">
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-sm font-semibold text-primary-foreground"
          >
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-col">
            <p className="font-heading text-base leading-6 font-semibold lg:[@media(min-height:880px)]:text-lg lg:[@media(min-height:880px)]:leading-8">
              {title}
            </p>
            <p className="text-sm text-muted-foreground lg:[@media(min-height:880px)]:text-base">
              {description}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function LeadFit({ fit }: { fit: LevelOneFit }) {
  return (
    <BriefingPanel>
      <BriefingList
        label="Quem a empresa atende"
        layout="inline"
        items={fit.accepted}
        icon={<CircleCheck className="h-lh w-4 shrink-0 text-success" />}
      />
      <BriefingList
        label="O que impede o atendimento (red flags)"
        items={fit.blockers}
        icon={<CircleX className="h-lh w-4 shrink-0 text-destructive" />}
        empty="Nenhuma red flag cadastrada."
      />
    </BriefingPanel>
  );
}

function ConversationGoals({
  goals,
  companyContext,
}: {
  goals: string[];
  companyContext: LevelCriterionRow[];
}) {
  return (
    <BriefingPanel>
      <BriefingList
        label="O que não pode faltar"
        layout={goals.length > SINGLE_COLUMN_GOALS ? "columns" : "stack"}
        items={goals}
        icon={<Circle className="h-lh w-4 shrink-0 text-muted-foreground" />}
      />
      {companyContext.length > 0 && (
        <BriefingBlock label={COMPANY_CONTEXT_LABEL}>
          <LevelCriteriaList
            criteria={companyContext}
            label={COMPANY_CONTEXT_LABEL}
          />
        </BriefingBlock>
      )}
    </BriefingPanel>
  );
}

function BriefingPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col divide-y rounded-lg border *:px-5 *:py-3.5 lg:h-full lg:[@media(min-height:880px)]:*:py-6 lg:[&>:last-child]:flex-1">
      {children}
    </div>
  );
}

const LIST_LAYOUTS = {
  stack: "flex flex-col",
  inline: "flex flex-wrap gap-x-6",
  columns: "grid gap-x-6 sm:grid-cols-2",
} as const;

function BriefingList({
  label,
  items,
  icon,
  layout = "stack",
  empty,
}: {
  label: string;
  items: string[];
  icon: ReactNode;
  layout?: keyof typeof LIST_LAYOUTS;
  empty?: string;
}) {
  return (
    <BriefingBlock label={label}>
      {items.length > 0 ? (
        <ul
          aria-label={label}
          className={cn(
            "gap-y-1 lg:[@media(min-height:880px)]:gap-y-2.5",
            LIST_LAYOUTS[layout],
          )}
        >
          {items.map((item, index) => (
            <li
              key={`${index}-${item}`}
              className="flex gap-2.5 text-sm lg:[@media(min-height:880px)]:text-base"
            >
              {icon}
              <span className="min-w-0 break-words">{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </BriefingBlock>
  );
}

function BriefingConcepts({
  concepts,
}: {
  concepts: LevelBriefing["concepts"];
}) {
  return (
    <dl className="mt-auto grid gap-x-8 gap-y-4 rounded-lg bg-muted/50 px-5 py-3.5 sm:grid-cols-[6fr_5fr_6fr]">
      {concepts.map(({ term, definition }) => (
        <div key={term} className="flex flex-col gap-0.5">
          <dt className="text-sm font-semibold">{term}</dt>
          <dd className="text-xs leading-5 text-pretty text-muted-foreground lg:[@media(min-height:880px)]:text-sm">
            {definition}
          </dd>
        </div>
      ))}
    </dl>
  );
}
