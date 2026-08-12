import type { LevelBriefing } from "@/types/domain";

type SimulationBriefingProps = {
  briefing: LevelBriefing;
  objective: string;
};

export function SimulationBriefing({
  briefing,
  objective,
}: SimulationBriefingProps) {
  return (
    <section
      aria-label="Briefing do nível"
      className="space-y-4 rounded-lg border border-primary/20 bg-primary/5 p-4"
    >
      <h2 className="font-semibold">Antes de começar</h2>
      <BriefingBlock label="Objetivo" text={objective} />
      <BriefingBlock label="Cenário" text={briefing.scenario} />
      <div className="space-y-2">
        <p className="text-sm font-semibold">Exemplo de interação</p>
        <ExampleLine label="Vendedor" text={briefing.example.seller} />
        <ExampleLine label="Lead" text={briefing.example.lead} />
      </div>
      <BriefingBlock
        label="Comportamento esperado"
        text={briefing.expectedBehavior}
      />
    </section>
  );
}

function BriefingBlock({ label, text }: { label: string; text: string }) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function ExampleLine({ label, text }: { label: string; text: string }) {
  return (
    <div className="rounded-md bg-background p-3 text-sm">
      <span className="font-semibold">{label}</span>
      <span className="text-muted-foreground"> — {text}</span>
    </div>
  );
}
