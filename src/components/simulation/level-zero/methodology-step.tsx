"use client";

import { ArrowLeft, ArrowRight, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CardFlip from "@/components/ui/flip-card";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function MethodologyStep({ progress, salesFramework }: { progress: LevelZeroProgress; salesFramework: string }) {
  return progress.step === "methodologyIntro" ? (
    <MethodologyIntro progress={progress} salesFramework={salesFramework} />
  ) : (
    <MethodologyCards progress={progress} salesFramework={salesFramework} />
  );
}

function MethodologyIntro({ progress, salesFramework }: { progress: LevelZeroProgress; salesFramework: string }) {
  return (
    <>
      <DialogHeader>
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-muted-foreground"><ListChecks className="size-5" /></div>
        <DialogTitle>A Metodologia de vendas</DialogTitle>
        <DialogDescription>Seu método de vendas é {salesFramework}.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 rounded-lg border bg-background p-4">
        <p className="text-sm font-semibold">Como usar a metodologia?</p>
        <p className="text-sm leading-6 text-muted-foreground">O método de vendas serve como trilho. Ele ajuda você a saber o que investigar, quando aprofundar e como decidir se vale avançar.</p>
        <p className="text-sm leading-6 text-muted-foreground">Nas próximas fases, o jogo vai observar se você usa esse método com naturalidade: pergunta, escuta, confirma evidências e registra o que sustenta a passagem para o closer.</p>
      </div>
      <StepActions back={() => progress.setStep("leadForm")} next={() => progress.setStep("methodologyCards")} nextLabel="Ver mais" />
    </>
  );
}

function MethodologyCards({ progress, salesFramework }: { progress: LevelZeroProgress; salesFramework: string }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Aplicações do método</DialogTitle>
        <DialogDescription>Vire os cards para revisar como conduzir a conversa pelo método {salesFramework}.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {progress.methodologyCards.map((card) => (
          <CardFlip
            aria-label={card.title}
            back={<MethodologyCardBack answer={card.answer} title={card.title} />}
            className="min-h-72 overflow-hidden"
            data-testid="methodology-flip-card"
            flipped={Boolean(progress.flippedMethodologyCards[card.id])}
            front={<MethodologyCardFront prompt={card.prompt} />}
            key={card.id}
            onFlip={() => progress.toggleMethodologyCard(card.id)}
          />
        ))}
      </div>
      <StepActions
        back={() => progress.setStep("methodologyIntro")}
        disabled={!progress.allMethodologyCardsReviewed}
        next={progress.openCompletionStep}
        nextLabel="Concluir"
      />
    </>
  );
}

function StepActions({ back, disabled, next, nextLabel }: { back: () => void; disabled?: boolean; next: () => void; nextLabel: string }) {
  return <footer className="flex justify-end gap-2"><Button onClick={back} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button><Button disabled={disabled} onClick={next} type="button">{nextLabel}<ArrowRight className="size-4" /></Button></footer>;
}

function MethodologyCardFront({ prompt }: { prompt: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="mt-3 block font-medium leading-5 text-balance">{prompt}</span></span><span className="text-sm text-muted-foreground">Clique para virar</span></span>;
}

function MethodologyCardBack({ answer, title }: { answer: string; title: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block font-medium leading-5">Como aplicar</span><span className="mt-3 block text-sm leading-5 text-muted-foreground text-balance">{answer}</span></span><span className="text-xs font-medium text-muted-foreground">Clique para voltar</span></span>;
}
