"use client";

import { ArrowLeft, ArrowRight, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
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
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary"><ListChecks className="size-5" /></div>
        <DialogTitle>A Metodologia de vendas</DialogTitle>
        <DialogDescription>Como decidir se uma conversa tem condições de avançar para uma negociação?</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 rounded-lg border bg-background p-4">
        <p className="text-sm font-semibold">O que é BANT?</p>
        <p className="text-sm leading-6 text-muted-foreground">BANT é um método para organizar quatro informações sobre uma possível compra. O nome vem das iniciais em inglês: Budget, Authority, Need e Timing.</p>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
          <li><strong>Orçamento:</strong> existe dinheiro disponível ou um processo para aprovar o investimento?</li>
          <li><strong>Autoridade:</strong> quem participa da decisão e quem pode aprovar a compra?</li>
          <li><strong>Necessidade:</strong> qual problema o cliente precisa resolver e como ele afeta a empresa?</li>
          <li><strong>Prazo:</strong> quando o problema precisa ser resolvido e por que essa data importa?</li>
        </ul>
        <p className="text-sm leading-6 text-muted-foreground">Você não precisa perguntar nessa ordem. Comece entendendo o problema e investigue o que faltar. Se a pessoa não souber uma resposta, registre a pendência e combine como descobri-la. Nos cartões, você vai aplicar cada critério ao mesmo caso que usou no formulário.</p>
      </div>
      <StepActions back={() => progress.setStep("leadForm")} next={() => progress.setStep("methodologyCards")} nextLabel="Ver mais" />
    </>
  );
}

function MethodologyCards({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Aplicações do método</DialogTitle>
        <DialogDescription>Vire os quatro cards para ver perguntas e exemplos de cada critério BANT.</DialogDescription>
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
        back={() => progress.setStep("methodologyIntro")}
        disabled={!progress.allMethodologyCardsReviewed}
        next={() => progress.setStep("practice")}
        nextLabel="Praticar BANT"
      />
    </>
  );
}

function StepActions({ back, disabled, next, nextLabel }: { back: () => void; disabled?: boolean; next: () => void; nextLabel: string }) {
  return <footer className="flex justify-end gap-2"><Button onClick={back} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button><Button disabled={disabled} onClick={next} type="button">{nextLabel}<ArrowRight className="size-4" /></Button></footer>;
}

function MethodologyCardFront({ prompt, title }: { prompt: string; title: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block font-medium leading-5 text-balance">{prompt}</span></span><span className="text-sm text-primary">Clique para virar</span></span>;
}

function MethodologyCardBack({ answer, title }: { answer: string; title: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block font-medium leading-5">Como aplicar</span><span className="mt-3 block text-sm leading-5 text-muted-foreground text-balance">{answer}</span></span><span className="text-xs font-medium text-primary">Clique para voltar</span></span>;
}
