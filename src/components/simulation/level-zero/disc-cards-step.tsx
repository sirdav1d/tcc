"use client";

import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Brain, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CardFlip from "@/components/ui/flip-card";
import { LEVEL_ZERO_FLASHCARDS } from "@/helpers/game/level-zero";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function DiscCardsStep({ progress }: { progress: LevelZeroProgress }) {
  if (progress.step === "sdr") return <SdrStep progress={progress} />;
  if (progress.step === "disc") return <DiscIntroStep progress={progress} />;
  return <DiscCards progress={progress} />;
}

function SdrStep({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <StepHeader icon={<Target className="size-5" />} title="Boas-vindas ao treino SDR">
        Antes de iniciar o seu treinamento, vamos começar entendendo o papel do SDR.
      </StepHeader>
      <InformationBox title="Qual é o papel de um SDR?">
        O SDR abre boas conversas. Ele escuta, entende o contexto, confirma se existe fit e registra o que o closer precisa saber para continuar com cuidado.
        <br /><br />
        Aqui você vai praticar perguntas melhores, leitura do lead e registro no CRM. Não precisa decorar. Leia, vire os cards e avance no seu ritmo.
      </InformationBox>
      <DialogActions onNext={() => progress.setStep("disc")} />
    </>
  );
}

function DiscIntroStep({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <StepHeader icon={<Brain className="size-5" />} title="Leia o jeito do lead">
        DiSC ajuda você a escolher tom, ritmo e nível de detalhe.
      </StepHeader>
      <InformationBox title="O que é DiSC?">
        O DiSC é um mapa simples de preferências de conversa. Alguns leads querem objetividade; outros precisam de vínculo, segurança ou dados antes de agendar uma reunião ou avançar.
        <br /><br />
        Use o perfil como ponto de partida, não como rótulo. Ele ajuda você a cuidar da conversa, adaptar a abordagem e manter o método.
      </InformationBox>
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
      <StepHeader title="Quatro perfis para orientar sua abordagem">
        Vire cada card para estudar. Clique novamente para voltar à frente.
      </StepHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        {LEVEL_ZERO_FLASHCARDS.map((card) => (
          <CardFlip
            aria-label={card.title}
            back={<CardBack answer={card.answer} title={card.title} />}
            className="min-h-72 overflow-hidden"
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
        nextLabel="Continuar para o CRM"
        onBack={() => progress.setStep("disc")}
        onNext={() => progress.setStep("crmIntro")}
      />
    </>
  );
}

function StepHeader({ children, icon, title }: { children: ReactNode; icon?: ReactNode; title: string }) {
  return (
    <DialogHeader>
      {icon ? <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">{icon}</div> : null}
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{children}</DialogDescription>
    </DialogHeader>
  );
}

function InformationBox({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="space-y-3 rounded-lg border bg-background p-4">
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-sm leading-6 text-muted-foreground">{children}</p>
    </div>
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
  return <span className="grid h-full content-between gap-3 overflow-hidden"><span><span className="block text-xs font-semibold uppercase text-muted-foreground">{title}</span><span className="mt-3 block font-medium leading-5">Como conduzir</span><span className="mt-3 block text-sm leading-5 text-muted-foreground">{answer}</span></span><span className="text-xs font-medium text-primary">Clique para voltar</span></span>;
}
