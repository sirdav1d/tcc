import { ArrowRight } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { LevelCriteriaList } from "@/components/simulation/level-criteria-list";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ARENA_LEVEL_COUNT } from "@/constants/levels";
import { PEDAGOGY_RUBRICS } from "@/constants/pedagogy";
import { SIMULATOR_MODULES } from "@/constants/simulator-modules";
import type { LevelBriefing, LevelCriterionRow, LevelDefinition } from "@/types/domain";

type SimulationBriefingProps = {
  level: LevelDefinition;
  criteria: LevelCriterionRow[];
  companyContext: LevelCriterionRow[];
  notice?: ReactNode;
  pending?: boolean;
  onAdvance?: () => void;
  backAction?: ReactNode;
};

export function SimulationBriefing({ level, criteria, companyContext, notice, pending, onAdvance, backAction }: SimulationBriefingProps) {
  const concepts = level.briefing?.concepts ?? [];
  return <section aria-label="Briefing do nível" className="flex min-w-0 flex-col">
    <Card variant="lesson">
      <BriefingModule level={level} />
      <SimulationScrollContent label="Conteúdo do briefing">
        {/* Two columns use the width on desktop so the briefing fits without scrolling. */}
        <div className="grid gap-x-20 gap-y-5 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <BriefingBlock label="Por que este módulo"><p className="text-sm leading-relaxed text-muted-foreground">{level.purpose}</p></BriefingBlock>
            <BriefingBlock label="Sua missão nesta conversa"><p className="text-base leading-snug font-semibold">{PEDAGOGY_RUBRICS[level.id].guidance}</p></BriefingBlock>
            {companyContext.length > 0 && <BriefingBlock label="Contexto da empresa"><LevelCriteriaList criteria={companyContext} label="Contexto da empresa" /></BriefingBlock>}
            {concepts.length > 0 && <BriefingConcepts concepts={concepts} />}
          </div>
          <div className="flex flex-col gap-5">
            {notice}
            <BriefingBlock label={level.id === 1 ? "Critérios do seu ICP" : "Critérios"}><LevelCriteriaList criteria={criteria} /></BriefingBlock>
          </div>
        </div>
      </SimulationScrollContent>
      {onAdvance && <CardFooter className="flex-wrap border-0">
        {backAction ?? <p className="text-xs text-muted-foreground">Etapa 1 de 4 · Leia o caso antes de praticar.</p>}
        <Button className="ml-auto" disabled={pending} onClick={onAdvance}>Avançar<ArrowRight data-icon="inline-end" /></Button>
      </CardFooter>}
    </Card>
  </section>;
}

function BriefingModule({ level }: { level: LevelDefinition }) {
  const simulatorModule = SIMULATOR_MODULES.find((candidate) => candidate.levelId === level.id);
  return <CardHeader>
    <div className="flex items-center gap-4">
      {simulatorModule && <Image src={simulatorModule.illustration} alt="" width={64} height={64} className="size-16 shrink-0 object-contain" />}
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold text-muted-foreground">Módulo {level.id} de {ARENA_LEVEL_COUNT}</p>
        {/* The lesson card only styles a direct header title, so this nested title keeps that size here. */}
        <CardTitle className="text-2xl font-semibold"><h2>{simulatorModule?.title ?? level.title}</h2></CardTitle>
      </div>
    </div>
  </CardHeader>;
}

function BriefingBlock({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex flex-col gap-1.5"><h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>{children}</div>;
}

function BriefingConcepts({ concepts }: { concepts: NonNullable<LevelBriefing["concepts"]> }) {
  return <Accordion type="single" collapsible className="rounded-lg border px-3">
    <AccordionItem value="concepts">
      <AccordionTrigger>Relembrar conceitos</AccordionTrigger>
      <AccordionContent>
        <dl className="flex flex-col gap-3">{concepts.map(({ term, definition }) => <div key={term} className="flex flex-col gap-0.5">
          <dt className="text-sm font-medium">{term}</dt><dd className="text-sm leading-relaxed text-muted-foreground">{definition}</dd>
        </div>)}</dl>
      </AccordionContent>
    </AccordionItem>
  </Accordion>;
}
