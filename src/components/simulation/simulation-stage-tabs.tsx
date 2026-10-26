"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GamePhase } from "@/types/domain";

const stages: Array<{ value: GamePhase; label: string }> = [
  { value: "briefing", label: "Briefing" },
  { value: "warmup", label: "Aquecimento" },
  { value: "simulation", label: "Simulação" },
  { value: "boss", label: "Desafio" },
];

export function SimulationStageTabs({ phase, allowed, disabled = false, onChange }: {
  phase: GamePhase;
  allowed: GamePhase[];
  disabled?: boolean;
  onChange: (phase: GamePhase) => void;
}) {
  const currentIndex = stages.findIndex((stage) => stage.value === phase);
  return <Tabs value={phase} onValueChange={(value) => {
    const next = value as GamePhase;
    if (!disabled && allowed.includes(next)) onChange(next);
  }}>
    <TabsList variant="segmented" aria-label="Etapas do nível">
      {stages.map((stage, index) => <TabsTrigger key={stage.value} value={stage.value}
        disabled={disabled || (index > currentIndex && !allowed.includes(stage.value))}
        aria-disabled={disabled || (stage.value !== phase && !allowed.includes(stage.value))}
        aria-current={stage.value === phase ? "step" : undefined}>
        {stage.label}
      </TabsTrigger>)}
    </TabsList>
  </Tabs>;
}
