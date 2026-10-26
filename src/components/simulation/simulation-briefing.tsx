import { ArrowRight, ClipboardList } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Card, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { Message, MessageContent, MessageGroup, MessageHeader } from "@/components/ui/message";
import { Separator } from "@/components/ui/separator";
import type { LevelBriefing, LevelDefinition } from "@/types/domain";

type SimulationBriefingProps = {
  briefing: LevelBriefing;
  objective: string;
  level?: LevelDefinition;
  pending?: boolean;
  onAdvance?: () => void;
  backAction?: ReactNode;
};

export function SimulationBriefing({ briefing, objective, level, pending, onAdvance, backAction }: SimulationBriefingProps) {
  return <section aria-label="Briefing do nível" className={level ? "grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]" : "flex min-w-0 flex-col"}>
    <Card variant="lesson">
      <CardHeader><CardTitle><h2>Antes de começar</h2></CardTitle></CardHeader>
      <SimulationScrollContent label="Conteúdo do briefing">
        <BriefingBlock label="Objetivo" text={objective} />
        <BriefingBlock label="Cenário" text={briefing.scenario} />
        {briefing.concepts?.length ? <BriefingConcepts concepts={briefing.concepts} /> : null}
        <div className="flex flex-col gap-4">
          <h3 className="text-xs font-semibold text-muted-foreground">Exemplo de interação</h3>
          <MessageGroup className="gap-3" aria-label="Exemplo ilustrativo de conversa">
            <ExampleLine label="Vendedor" text={briefing.example.seller} align="end" />
            <ExampleLine label="Lead" text={briefing.example.lead} align="start" />
          </MessageGroup>
        </div>
        {!level && <BriefingBlock label="Comportamento esperado" text={briefing.expectedBehavior} />}
      </SimulationScrollContent>
      {onAdvance && <CardFooter className="flex-wrap border-0">
        {backAction ?? <p className="text-xs text-muted-foreground">Etapa 1 de 4 · Leia o caso antes de praticar.</p>}
        <Button className="ml-auto" disabled={pending} onClick={onAdvance}>Avançar<ArrowRight data-icon="inline-end" /></Button>
      </CardFooter>}
    </Card>
    {level && <BriefingObjectives level={level} expectedBehavior={briefing.expectedBehavior} />}
  </section>;
}

function BriefingBlock({ label, text }: { label: string; text: string }) {
  return <div className="flex flex-col gap-1.5"><h3 className="text-xs font-semibold text-muted-foreground">{label}</h3><p className="text-sm leading-relaxed text-muted-foreground">{text}</p></div>;
}

function BriefingConcepts({ concepts }: { concepts: NonNullable<LevelBriefing["concepts"]> }) {
  return <div className="flex flex-col gap-1.5">
    <h3 className="text-xs font-semibold text-muted-foreground">Conceitos</h3>
    <dl className="flex flex-col gap-3">{concepts.map(({ term, definition }) => <div key={term} className="flex flex-col gap-0.5">
      <dt className="text-sm font-medium">{term}</dt><dd className="text-sm leading-relaxed text-muted-foreground">{definition}</dd>
    </div>)}</dl>
  </div>;
}

function ExampleLine({ label, text, align }: { label: string; text: string; align: "start" | "end" }) {
  return <Message align={align}><MessageContent className="gap-1.5">
    <MessageHeader className="px-0 text-[11px]">{label}</MessageHeader>
    <Bubble size="lg" variant={align === "end" ? "tinted" : "outline"} className="max-w-[calc(100%-48px)]" align={align}><BubbleContent>{text}</BubbleContent></Bubble>
  </MessageContent></Message>;
}

function BriefingObjectives({ level, expectedBehavior }: { level: LevelDefinition; expectedBehavior: string }) {
  return <Card variant="lesson" className="h-auto lg:h-(--simulation-panel-height)">
    <CardHeader><CardTitle><h3 className="text-lg">O que você vai praticar</h3></CardTitle></CardHeader>
    <SimulationScrollContent label="Objetivos do nível" className="gap-6">
      <ol className="flex flex-col gap-6">{level.warmup.map((objective, index) => <li className="flex gap-2.5" key={objective}>
        <span className="text-xs text-muted-foreground" aria-hidden="true">0{index + 1}</span><p className="text-sm leading-6">{objective}</p>
      </li>)}</ol>
      <Separator />
      <BriefingBlock label="Na conversa" text={expectedBehavior} />
    </SimulationScrollContent>
    <CardFooter className="border-0"><Alert variant="muted" role="note"><ClipboardList /><AlertDescription>{level.crmRequired
        ? "Neste nível, conversa e CRM são avaliados em conjunto."
        : "Neste nível, o foco é a conversa. O CRM entra a partir do Nível 4."}</AlertDescription></Alert></CardFooter>
  </Card>;
}
