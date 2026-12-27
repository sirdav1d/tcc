"use client";

import { useState } from "react";
import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildDiagnosisPanel, leadFirstName } from "@/helpers/game/level-two-progress";
import type { GamePhase } from "@/types/domain";
import type { AttemptDiagnosis } from "@/types/simulation";

// The side panel of the diagnosis: the three stages and, in the simulation, one idea of what to ask at a time.
export function DiagnosisPanel({ leadName, phase, diagnosis, ideas }: {
  leadName: string | null | undefined;
  phase: GamePhase;
  diagnosis: AttemptDiagnosis;
  ideas?: string[] | null;
}) {
  const panel = buildDiagnosisPanel(diagnosis, phase, ideas);
  const firstName = leadFirstName(leadName);
  return (
    <div className="flex flex-col gap-3 text-sm leading-6">
      <p className="font-medium">{firstName ? `Descubra do que ${firstName} precisa.` : "Descubra do que o lead precisa."}</p>
      <StageList label="Etapas do diagnóstico" stages={panel.stages} />
      {panel.complete && <p className="text-muted-foreground">Você já pode escrever o diagnóstico. Se ainda tiver dúvida, feche o diagnóstico e continue a conversa.</p>}
      {/* The key drops the position reached in the previous ideas: each answer brings its own. */}
      {panel.ideas.length > 0 && <QuestionIdea key={panel.ideas.join()} ideas={panel.ideas} />}
    </div>
  );
}

// The stages of a conversation panel: the ones the lead has covered are marked as done.
export function StageList({ label, stages }: { label: string; stages: Array<{ id: string; label: string; done: boolean }> }) {
  return (
    <ul aria-label={label} className="flex flex-col gap-1.5">
      {stages.map((stage) => (
        <li key={stage.id} data-done={stage.done} className="flex items-center gap-2">
          {stage.done ? <Check aria-hidden="true" className="size-4 text-success" /> : <Circle aria-hidden="true" className="size-4 text-muted-foreground" />}
          <span className="sr-only">{stage.done ? "Concluída: " : "Pendente: "}</span>
          {stage.label}
        </li>
      ))}
    </ul>
  );
}

export function QuestionIdea({ ideas }: { ideas: string[] }) {
  const [index, setIndex] = useState(0);
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-muted/70 px-3.5 py-3">
      <p className="text-xs text-muted-foreground">Uma ideia do que dizer agora</p>
      <p aria-live="polite">{ideas[index % ideas.length]}</p>
      {ideas.length > 1 && <Button variant="ghost" size="sm" className="-ml-2 self-start" onClick={() => setIndex(index + 1)}>Outra ideia</Button>}
    </div>
  );
}
