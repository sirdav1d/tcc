"use client";

import { ListChecks } from "lucide-react";
import { StepActions } from "@/components/simulation/level-zero/step-actions";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CardFlip from "@/components/ui/flip-card";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function MethodologyStep({ progress }: { progress: LevelZeroProgress }) {
  return progress.step === "methodologyIntro" ? (
    <MethodologyIntro progress={progress} />
  ) : (
    <MethodologyCards progress={progress} />
  );
}

function MethodologyIntro({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <DialogHeader>
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-muted-foreground"><ListChecks className="size-5" /></div>
        <DialogTitle>A Metodologia de vendas</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 text-sm leading-6 text-muted-foreground">
        <DialogDescription className="leading-6"><strong>BANT</strong> organiza quatro critérios para avaliar uma possível compra:</DialogDescription>
        <ul className="space-y-1">
          <li><strong>Orçamento:</strong> há verba ou um processo para aprová-la?</li>
          <li><strong>Autoridade:</strong> quem participa da decisão e quem aprova?</li>
          <li><strong>Necessidade:</strong> qual é o problema e seu impacto?</li>
          <li><strong>Prazo:</strong> quando precisa resolver e por quê?</li>
        </ul>
        <p>Primeiro, entenda <strong>qual problema o cliente precisa resolver</strong>. Se ele não souber alguma resposta, <strong>anote o que falta descobrir</strong> e pergunte quem pode ajudar a confirmar.</p>
      </div>
      <StepActions onBack={() => progress.setStep("leadForm")} onNext={() => progress.setStep("methodologyCards")} nextLabel="Ver mais" />
    </>
  );
}

function MethodologyCards({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Aplicações do método</DialogTitle>
        <DialogDescription className="sr-only">Vire os quatro cards para ver perguntas e exemplos de cada critério BANT.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        {progress.methodologyCards.map((card) => (
          <CardFlip
            aria-label={card.title}
            back={<MethodologyCardBack answer={card.answer} title={card.title} />}
            className="min-h-72 overflow-hidden"
            data-testid="methodology-flip-card"
            flipped={Boolean(progress.flippedMethodologyCards[card.id])}
            front={<MethodologyCardFront prompt={card.prompt} title={card.title} />}
            key={card.id}
            onFlip={() => progress.toggleMethodologyCard(card.id)}
          />
        ))}
      </div>
      <StepActions
        onBack={() => progress.setStep("methodologyIntro")}
        disabled={!progress.allMethodologyCardsReviewed}
        onNext={() => progress.setStep("practice")}
        nextLabel="Praticar BANT"
      />
    </>
  );
}

function MethodologyCardFront({ prompt, title }: { prompt: string; title: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block font-medium leading-5 text-balance">{prompt}</span></span><span className="text-sm text-muted-foreground">Clique para virar</span></span>;
}

function MethodologyCardBack({ answer, title }: { answer: string; title: string }) {
  return <span className="grid h-full content-between gap-2 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-2 block text-sm leading-5 text-muted-foreground">{answer}</span></span><span className="text-xs font-medium text-muted-foreground">Clique para voltar</span></span>;
}
