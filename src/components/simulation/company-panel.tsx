import { CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { OfferConditions } from "@/components/simulation/negotiation-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildLevelOneFit } from "@/helpers/game/level-criteria";
import { cn } from "@/lib/utils";
import type { IcpCriteria } from "@/types/domain";
import type { AttemptNegotiation } from "@/types/simulation";

// Level 5: what the seller may look up about the company. It never says what the lead has already answered.
export function CompanyPanel({ icpCriteria, negotiation }: { icpCriteria: IcpCriteria | null; negotiation: AttemptNegotiation | null }) {
  const fit = buildLevelOneFit(icpCriteria);
  return (
    <Card variant="lesson" className="h-auto min-w-0 lg:min-h-[calc(var(--simulation-panel-height)-4rem)] [--card-spacing:20px]">
      <CardHeader>
        <CardTitle><h3 className="text-lg">Dicas</h3></CardTitle>
        <CardDescription className="text-xs leading-5">Compare o que o lead conta com o que a empresa atende e oferece.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-5 px-(--card-spacing) pb-5 text-sm leading-6">
          {fit && <CriteriaList label="Quem a empresa atende" items={fit.accepted} Icon={CircleCheck} iconClass="text-success" />}
          {fit && <CriteriaList label="O que impede o atendimento" items={fit.blockers} Icon={CircleX} iconClass="text-destructive" empty="A empresa não cadastrou nenhum impedimento." />}
          {negotiation && <OfferConditions conditions={negotiation.conditions} />}
        </div>
      </CardContent>
    </Card>
  );
}

function CriteriaList({ label, items, Icon, iconClass, empty }: { label: string; items: string[]; Icon: LucideIcon; iconClass: string; empty?: string }) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <p className="font-medium">{label}</p>
      {items.length > 0
        ? <ul aria-label={label} className="flex flex-col gap-1">
            {items.map((item, index) => <li key={`${index}-${item}`} className="flex gap-2.5"><Icon aria-hidden="true" className={cn("h-lh w-4 shrink-0", iconClass)} /><span className="min-w-0 [overflow-wrap:anywhere]">{item}</span></li>)}
          </ul>
        : <p className="text-muted-foreground">{empty}</p>}
    </section>
  );
}
