"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Brain, Target } from "lucide-react";
import { AiQuotaDetails } from "@/components/ai-usage/quota-details";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CardFlip from "@/components/ui/flip-card";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function DiscCardsStep({ progress }: { progress: LevelZeroProgress }) {
  if (progress.step === "sdr") return <SdrStep progress={progress} />;
  if (progress.step === "disc") return <DiscIntroStep progress={progress} />;
  return <DiscCards progress={progress} />;
}

function SdrStep({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <StepHeader icon={<Target className="size-5" />} title="Qual é o papel de um SDR?" />
      <div className="space-y-4 text-sm leading-6 text-muted-foreground">
        <DialogDescription className="leading-6"><strong>SDR</strong> é o profissional que faz os <strong>primeiros contatos</strong> com possíveis clientes. Essa etapa é chamada de <strong>pré-vendas</strong>. Você faz perguntas, entende a necessidade da pessoa e verifica se o produto ou serviço da sua empresa pode ajudar.</DialogDescription>
        <p>Neste treino, você vai aprender a <strong>adaptar a conversa</strong>, <strong>registrar o que descobriu</strong> e <strong>decidir o que ainda precisa confirmar</strong>. Cada assunto será explicado antes da prática. Você pode consultar as explicações e tentar novamente quantas vezes precisar.</p>
        <p>O processo de vendas também conta com o <strong>closer</strong>, responsável por <strong>concluir a negociação e fechar a venda</strong>. Não vamos abordar esse papel por enquanto.</p>
      </div>
      <ExamplePreparation progress={progress} />
    </>
  );
}

function ExamplePreparation({ progress }: { progress: LevelZeroProgress }) {
  const { example, error, canConfigure, aiUsage, isLoading, prepare } = progress.examples;
  if (example) return <DialogActions onNext={() => progress.setStep("disc")} />;
  return (
    <>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {aiUsage ? <AiQuotaDetails usage={aiUsage} /> : null}
      {canConfigure ? <Link className="text-sm underline" href="/dashboard/configuracao">Configurar minha empresa</Link> : null}
      {isLoading ? <p role="status">Preparando os exemplos da sua empresa. Isso pode levar alguns segundos.</p> : null}
      <footer className="flex justify-end">
        <Button disabled={isLoading} onClick={prepare} type="button">{error ? "Tentar novamente" : "Preparar meu treino"}</Button>
      </footer>
    </>
  );
}

function DiscIntroStep({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <StepHeader icon={<Brain className="size-5" />} title="O que é DiSC?" />
      <div className="space-y-4 text-sm leading-6 text-muted-foreground">
        <DialogDescription className="leading-6"><strong>DiSC</strong> é um modelo que organiza preferências de comportamento em <strong>quatro perfis</strong>. Neste treino, ele ajuda você a escolher o <strong>ritmo da conversa</strong> e a <strong>quantidade de detalhes</strong> que apresenta ao possível cliente.</DialogDescription>
        <p>Nos próximos cartões, você vai conhecer cada perfil e aprender como <strong>adaptar sua conversa</strong>.</p>
        <p>Observe o que a pessoa demonstra e <strong>confirme suas preferências</strong>. O perfil é <strong>uma orientação, não um rótulo nem um diagnóstico</strong>.</p>
      </div>
      <DialogActions
        backLabel="Voltar"
        onBack={() => progress.setStep("sdr")}
        nextLabel="Ver perfis DiSC"
        onNext={() => progress.setStep("discCards")}
      />
    </>
  );
}

function DiscCards({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <StepHeader icon={<Brain className="size-5" />} title="Quatro perfis para orientar sua abordagem" />
      <div className="grid gap-3 sm:grid-cols-2">
        {progress.discCards.map((card) => (
          <CardFlip
            aria-label={card.title}
            back={<CardBack answer={card.answer} title={card.title} />}
            className="min-h-44 overflow-hidden"
            data-testid="disc-flip-card"
            flipped={Boolean(progress.flippedDiscCards[card.id])}
            front={<CardFront prompt={card.prompt} title={card.title} />}
            key={card.id}
            onFlip={() => progress.toggleDiscCard(card.id)}
          />
        ))}
      </div>
      <DialogActions
        backLabel="Voltar"
        disabled={!progress.allFlashcardsReviewed}
        nextLabel="Aprender sobre CRM"
        onBack={() => progress.setStep("disc")}
        onNext={() => progress.setStep("crmIntro")}
      />
    </>
  );
}

function StepHeader({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <DialogHeader>
      <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">{icon}</div>
      <DialogTitle>{title}</DialogTitle>
    </DialogHeader>
  );
}

function DialogActions({
  backLabel,
  disabled,
  nextLabel = "Avançar",
  onBack,
  onNext,
}: {
  backLabel?: string;
  disabled?: boolean;
  nextLabel?: string;
  onBack?: () => void;
  onNext: () => void;
}) {
  return (
    <footer className="flex justify-end gap-2">
      {onBack ? <Button onClick={onBack} type="button" variant="outline"><ArrowLeft className="size-4" />{backLabel}</Button> : null}
      <Button disabled={disabled} onClick={onNext} type="button">{nextLabel}<ArrowRight className="size-4" /></Button>
    </footer>
  );
}

function CardFront({ prompt, title }: { prompt: string; title: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block font-medium leading-5">{prompt}</span></span><span className="text-sm text-primary">Clique para virar</span></span>;
}

function CardBack({ answer, title }: { answer: string; title: string }) {
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block text-sm leading-5 text-muted-foreground">{answer}</span></span><span className="text-xs font-medium text-primary">Clique para voltar</span></span>;
}
