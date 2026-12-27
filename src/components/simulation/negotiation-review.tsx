import { NEGOTIATION_MISTAKE_LABELS, NEGOTIATION_STAGES } from "@/constants/pedagogy";
import { negotiationLossRule } from "@/helpers/game/level-three-progress";
import { startsUpper } from "@/helpers/game/level-two-progress";
import type { AttemptNegotiation, AttemptView } from "@/types/simulation";

// The Level 3 review: what hid behind the objection, what answered it, and where the seller's words fell short. In the review of a sale it
// sits below the title of its moment.
export function NegotiationReview({ attempt, negotiation, heading: Heading = "h3" }: { attempt: AttemptView; negotiation: AttemptNegotiation; heading?: "h3" | "h4" }) {
  const result = negotiation.result;
  if (!result) return null;
  const rule = negotiationLossRule(attempt);
  const quotes = NEGOTIATION_STAGES.flatMap(({ id, label }) => {
    const quote = result.quotes[id];
    return quote ? [{ id, label, quote }] : [];
  });
  const covered = new Set(negotiation.stages.filter((stage) => stage.done).map((stage) => stage.id));
  const missing = NEGOTIATION_STAGES.filter(({ id }) => !covered.has(id));
  return <section aria-label="Negociação" className="flex min-w-0 flex-col gap-5">
    {rule && <p className="text-sm leading-relaxed">{rule}</p>}
    <div className="flex min-w-0 flex-col gap-1.5">
      <Heading className="text-sm font-semibold">O que estava por trás da objeção</Heading>
      <p className="text-sm leading-relaxed text-muted-foreground">Objeção: {result.objection}</p>
      <p className="text-sm leading-relaxed">{startsUpper(result.reason)}</p>
    </div>
    <div className="flex min-w-0 flex-col gap-1.5">
      <Heading className="text-sm font-semibold">O que resolvia o motivo real</Heading>
      <p className="text-sm leading-relaxed">{result.answer}</p>
    </div>
    {quotes.length > 0 && <div className="flex min-w-0 flex-col gap-2">
      <Heading className="text-sm font-semibold">O trecho que completou cada etapa</Heading>
      <ul aria-label="Trechos das etapas" className="flex flex-col gap-3">
        {quotes.map(({ id, label, quote }) => <li key={id} className="flex min-w-0 flex-col gap-1 border-l-2 pl-3 text-sm leading-relaxed">
          <span className="text-muted-foreground">{label}</span>
          <p className="[overflow-wrap:anywhere]">“{quote}”</p>
        </li>)}
      </ul>
    </div>}
    {missing.length > 0 && <div className="flex min-w-0 flex-col gap-2">
      <Heading className="text-sm font-semibold">Etapas que faltaram</Heading>
      <ul aria-label="Etapas que faltaram" className="flex list-disc flex-col gap-1 pl-4 text-sm leading-relaxed text-muted-foreground">
        {missing.map(({ id, label }) => <li key={id}>{label}</li>)}
      </ul>
    </div>}
    {result.mistakes.length > 0 && <div className="flex min-w-0 flex-col gap-2">
      <Heading className="text-sm font-semibold">Erros da conversa</Heading>
      <ul aria-label="Erros da conversa" className="flex flex-col gap-3">
        {result.mistakes.map((mistake, index) => <li key={`${index}-${mistake.kind}`} className="flex min-w-0 flex-col gap-1 border-l-2 pl-3 text-sm leading-relaxed">
          <span className="font-medium">{NEGOTIATION_MISTAKE_LABELS[mistake.kind]}</span>
          <p className="[overflow-wrap:anywhere]">“{mistake.quote}”</p>
        </li>)}
      </ul>
    </div>}
  </section>;
}
