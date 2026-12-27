import { Check, Circle, CircleDot } from "lucide-react";
import { DiagnosisPanel } from "@/components/simulation/diagnosis-panel";
import { ChecklistSupport, type ChecklistSupportProps } from "@/components/simulation/level-one-checklist";
import { NegotiationPanel } from "@/components/simulation/negotiation-panel";
import { emptyDiagnosis } from "@/helpers/game/level-two-progress";
import type { AttemptDiagnosis, AttemptNegotiation, AttemptSale } from "@/types/simulation";

const MOMENTS: ReadonlyArray<{ id: AttemptSale["moment"]; label: string }> = [
  { id: "profile", label: "Perfil" },
  { id: "problem", label: "Problema" },
  { id: "offer", label: "Proposta" },
];

type SalePanelProps = ChecklistSupportProps & {
  sale: AttemptSale | null;
  leadName: string | null | undefined;
  diagnosis: AttemptDiagnosis | null;
  negotiation: AttemptNegotiation | null;
  ideas: string[] | null;
};

// The side panel of a sale: its three moments, then the panel of the level that taught the current one. Until the lead opens the
// conversation there is no sale yet, and the panel waits at the first moment.
export function SalePanel({ sale, ...content }: SalePanelProps) {
  const moment = sale?.moment ?? "profile";
  const current = MOMENTS.findIndex(({ id }) => id === moment);
  return (
    <div className="flex flex-col gap-4">
      {/* The list changes in silence, so the new moment is said here. */}
      <p aria-live="polite" className="sr-only">{`Momento atual da conversa: ${MOMENTS[current]?.label}.`}</p>
      <MomentList current={current} />
      <MomentContent moment={moment} {...content} />
    </div>
  );
}

function MomentList({ current }: { current: number }) {
  return (
    <ol aria-label="Momentos da conversa" className="flex flex-wrap justify-between gap-x-3 gap-y-1.5 border-b pb-3 text-sm leading-6">
      {MOMENTS.map(({ id, label }, index) => {
        if (index === current) return <li key={id} aria-current="step" data-done={false} className="flex items-center gap-1.5 font-medium"><CircleDot aria-hidden="true" className="size-4" />{label}</li>;
        const done = index < current;
        return (
          <li key={id} data-done={done} className="flex items-center gap-1.5 text-muted-foreground">
            {done ? <Check aria-hidden="true" className="size-4 text-success" /> : <Circle aria-hidden="true" className="size-4" />}
            <span className="sr-only">{done ? "Concluído: " : "Pendente: "}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

function MomentContent({ moment, leadName, diagnosis, negotiation, ideas, ...checklist }: Omit<SalePanelProps, "sale"> & { moment: AttemptSale["moment"] }) {
  const { phase } = checklist;
  if (moment === "profile") return <ChecklistSupport {...checklist} />;
  if (moment === "problem") return <DiagnosisPanel leadName={leadName} phase={phase} diagnosis={diagnosis ?? emptyDiagnosis(phase)} ideas={ideas} written={false} />;
  return <NegotiationPanel leadName={leadName} phase={phase} negotiation={negotiation} ideas={ideas} />;
}
