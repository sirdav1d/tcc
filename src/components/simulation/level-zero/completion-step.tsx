"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function CompletionStep({ progress, onExitReview }: {
  progress: LevelZeroProgress;
  onExitReview?: () => void;
}) {
  return (
    <>
      <DialogHeader>
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-muted-foreground"><Check className="size-5" /></div>
        <DialogTitle>Obrigado por concluir o Nível 0</DialogTitle>
        <DialogDescription>Você revisou os fundamentos, praticou o CRM e resolveu os exercícios de BANT e DiSC.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 rounded-lg border bg-background p-4">
        <p className="text-sm leading-6 text-muted-foreground">A partir do Nível 1, vamos aplicar simulações de leads para você treinar o que aprendeu aqui. Continue com calma: pergunte antes de apresentar solução, conduza a conversa até cumprir os critérios de cada nível e registre evidências no CRM quando necessário.</p>
        <p className="text-sm leading-6 text-muted-foreground">O objetivo não é acertar por sorte. É construir uma conversa clara o suficiente para decidir se vale avançar ou desqualificar o lead.</p>
        <p className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-muted-foreground">{progress.status}</p>
      </div>
      <footer className="flex justify-end gap-2">
        <Button onClick={() => progress.setStep("practice")} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button>
        <Button disabled={!progress.canComplete || progress.isPending} onClick={onExitReview ?? progress.complete} type="button">{onExitReview ? "Voltar à arena" : progress.isPending ? "Concluindo..." : "Seguir para o Nível 1"}<ArrowRight className="size-4" /></Button>
      </footer>
    </>
  );
}
