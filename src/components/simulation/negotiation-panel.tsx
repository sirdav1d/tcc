import { QuestionIdea, StageList } from "@/components/simulation/diagnosis-panel";
import { NEGOTIATION_STAGES } from "@/constants/pedagogy";
import { buildNegotiationPanel, leadRef } from "@/helpers/game/level-three-progress";
import type { GamePhase } from "@/types/domain";
import type { AttemptNegotiation } from "@/types/simulation";

// The side panel of the negotiation: the company's conditions, the three stages, then the next idea or instruction.
export function NegotiationPanel({ leadName, phase, negotiation, ideas }: {
  leadName: string | null | undefined;
  phase: GamePhase;
  negotiation: AttemptNegotiation | null;
  ideas?: string[] | null;
}) {
  // Before the opening the case is hidden; an ended attempt without a case only has its stages left.
  if (!negotiation) return <StageList label="Etapas da negociação" stages={NEGOTIATION_STAGES.map((stage) => ({ ...stage, done: false }))} />;
  const panel = buildNegotiationPanel(negotiation, phase, ideas);
  return (
    <div className="flex flex-col gap-4 text-sm leading-6">
      <OfferConditions conditions={negotiation.conditions} />
      <StageList label="Etapas da negociação" stages={panel.stages} />
      {/* The key drops the idea of the previous message: each answer brings its own. */}
      {panel.ideas.length > 0 && <QuestionIdea key={panel.ideas.join()} ideas={panel.ideas} />}
      {panel.answering && <p className="rounded-lg bg-muted/70 px-3.5 py-3">Use a condição que resolve o que {leadRef(leadName)} contou.</p>}
    </div>
  );
}

export function OfferConditions({ conditions }: { conditions: AttemptNegotiation["conditions"] }) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <p className="font-medium">O que você ainda pode oferecer</p>
      <ul aria-label="Condições da empresa" className="flex list-disc flex-col gap-1 pl-4">
        {conditions.map((condition) => <li key={condition.id}>{condition.text}</li>)}
      </ul>
    </section>
  );
}
