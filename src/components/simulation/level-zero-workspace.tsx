"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  ClipboardList,
  ListChecks,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import CardFlip from "@/components/ui/flip-card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  buildLevelZeroMethodologyCards,
  LEVEL_ZERO_FLASHCARDS,
  LEVEL_ZERO_MATCHES,
} from "@/helpers/game/level-zero";
import type { UserJourney } from "@/types/domain";

type LevelZeroWorkspaceProps = {
  onComplete: (journey: UserJourney) => void;
  salesFramework?: string;
};

type OnboardingStep =
  | "sdr"
  | "disc"
  | "discCards"
  | "crmIntro"
  | "leadForm"
  | "methodologyIntro"
  | "methodologyCards"
  | "completion";

type LeadDraft = {
  company: string;
  contactName: string;
  role: string;
  pain: string;
  nextStep: string;
};

const completionConfettiOptions = {
  particleCount: 140,
  scalar: 0.95,
  spread: 76,
  origin: { y: 0.36 },
};

const completionConfettiGlobalOptions = {
  resize: true,
  useWorker: false,
};

export function LevelZeroWorkspace({
  onComplete,
  salesFramework = "SPIN + BANT adaptado para pré-vendas consultivas",
}: LevelZeroWorkspaceProps) {
  const [sessionId] = useState(() => crypto.randomUUID());
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>("sdr");
  const onboardingOpen = true;
  const [flippedDiscCards, setFlippedDiscCards] = useState<Record<string, boolean>>({});
  const [reviewedDiscCards, setReviewedDiscCards] = useState<Record<string, boolean>>({});
  const [flippedMethodologyCards, setFlippedMethodologyCards] = useState<
    Record<string, boolean>
  >({});
  const [reviewedMethodologyCards, setReviewedMethodologyCards] = useState<
    Record<string, boolean>
  >({});
  const [leadDraft, setLeadDraft] = useState<LeadDraft>({
    company: "",
    contactName: "",
    role: "",
    pain: "",
    nextStep: "",
  });
  const [status, setStatus] = useState("Você pode voltar aqui e revisar os fundamentos quando quiser.");
  const [showCompletionConfetti, setShowCompletionConfetti] = useState(false);
  const [isPending, startTransition] = useTransition();
  const methodologyCards = useMemo(
    () => buildLevelZeroMethodologyCards(),
    []
  );
  const reviewedCount = Object.values(reviewedDiscCards).filter(Boolean).length;
  const reviewedMethodologyCount = Object.values(reviewedMethodologyCards).filter(
    Boolean
  ).length;
  const allFlashcardsReviewed = reviewedCount === LEVEL_ZERO_FLASHCARDS.length;
  const allMethodologyCardsReviewed =
    reviewedMethodologyCount === methodologyCards.length;
  const canCompleteFromOnboarding =
    allFlashcardsReviewed && allMethodologyCardsReviewed;

  function reviewDiscCard(cardId: string) {
    setReviewedDiscCards((current) => ({ ...current, [cardId]: true }));
  }

  function toggleDiscCard(cardId: string) {
    reviewDiscCard(cardId);
    setFlippedDiscCards((current) => ({ ...current, [cardId]: !current[cardId] }));
  }

  function toggleMethodologyCard(cardId: string) {
    setReviewedMethodologyCards((current) => ({ ...current, [cardId]: true }));
    setFlippedMethodologyCards((current) => ({
      ...current,
      [cardId]: !current[cardId],
    }));
  }

  function updateLeadDraft(field: keyof LeadDraft, value: string) {
    setLeadDraft((current) => ({ ...current, [field]: value }));
  }

  function openCompletionStep() {
    setShowCompletionConfetti(true);
    setOnboardingStep("completion");
  }

  function completeLevelZero() {
    if (!canCompleteFromOnboarding || isPending) {
      setStatus("Revise os perfis DiSC e os cards da metodologia antes de avançar.");
      return;
    }

    startTransition(async () => {
      const response = await fetch("/api/game/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete-level-zero",
          sessionId,
          flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
          matchScore: LEVEL_ZERO_MATCHES.length,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setStatus(data?.error ?? "Falha ao registrar conclusão do Nível 0.");
        return;
      }

      const data = (await response.json()) as { journey: UserJourney };
      setStatus("Nível 0 concluído.");
      onComplete(data.journey);
    });
  }

  return (
    <>
      {showCompletionConfetti ? (
        <Confetti
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-70 h-screen w-screen"
          globalOptions={completionConfettiGlobalOptions}
          options={completionConfettiOptions}
        />
      ) : null}
      <Dialog open={onboardingOpen}>
        <DialogContent
          className="overflow-y-auto sm:max-w-2xl"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          showCloseButton={false}
        >
          {onboardingStep === "sdr" ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                  <Target className="size-5" />
                </div>
                <DialogTitle>Boas-vindas ao treino SDR</DialogTitle>
                <DialogDescription>
                  Antes de iniciar o seu treinamento, vamos começar entendendo o papel do SDR.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">Qual é o papel de um SDR?</p>
                <p className="text-sm leading-6 text-muted-foreground">
                  O SDR abre boas conversas. Ele escuta, entende o contexto,
                  confirma se existe fit e registra o que o closer precisa saber
                  para continuar com cuidado.
                </p>
                <p className="text-sm leading-6 text-muted-foreground">
                  Aqui você vai praticar perguntas melhores, leitura do lead e
                  registro no CRM. Não precisa decorar. Leia, vire os cards e
                  avance no seu ritmo.
                </p>
              </div>
              <DialogFooter>
                <Button onClick={() => setOnboardingStep("disc")} type="button">
                  Avançar
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "disc" ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                  <Brain className="size-5" />
                </div>
                <DialogTitle>Leia o jeito do lead</DialogTitle>
                <DialogDescription>
                  DiSC ajuda você a escolher tom, ritmo e nível de detalhe.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">O que é DiSC?</p>
                <p className="text-sm leading-6 text-muted-foreground">
                  O DiSC é um mapa simples de preferências de conversa. Alguns
                  leads querem objetividade; outros precisam de vínculo,
                  segurança ou dados antes de agendar uma reunião ou avançar.
                </p>
                <p className="text-sm leading-6 text-muted-foreground">
                  Use o perfil como ponto de partida, não como rótulo. Ele ajuda
                  você a cuidar da conversa, adaptar a abordagem e manter o método.
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("sdr")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button onClick={() => setOnboardingStep("discCards")} type="button">
                  Ver perfis DiSC
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "discCards" ? (
            <>
              <DialogHeader>
                <DialogTitle>Quatro perfis para orientar sua abordagem</DialogTitle>
                <DialogDescription>
                  Vire cada card para estudar. Clique novamente para voltar à frente.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-2">
                {LEVEL_ZERO_FLASHCARDS.map((card) => {
                  const isFlipped = Boolean(flippedDiscCards[card.id]);

                  return (
                    <CardFlip
                      aria-label={card.title}
                      back={
                        <span className="grid h-full content-between gap-3 overflow-hidden">
                          <span>
                            <span className="block text-xs font-semibold uppercase text-muted-foreground">
                              {card.title}
                            </span>
                            <span className="mt-3 block font-medium leading-5">
                              Como conduzir
                            </span>
                            <span className="mt-3 block text-sm leading-5 text-muted-foreground">
                              {card.answer}
                            </span>
                          </span>
                          <span className="text-xs font-medium text-primary">
                            Clique para voltar
                          </span>
                        </span>
                      }
                      className="min-h-72 overflow-hidden"
                      data-testid="disc-flip-card"
                      flipped={isFlipped}
                      front={
                        <span className="grid h-full content-between gap-3 overflow-hidden">
                          <span>
                            <span className="block text-xs font-semibold uppercase text-muted-foreground">
                              {card.title}
                            </span>
                            <span className="mt-3 block font-medium leading-5">
                              {card.prompt}
                            </span>
                          </span>
                          <span className="text-sm text-primary">Clique para virar</span>
                        </span>
                      }
                      key={card.id}
                      onFlip={() => toggleDiscCard(card.id)}
                    />
                  );
                })}
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("disc")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button
                  disabled={!allFlashcardsReviewed}
                  onClick={() => setOnboardingStep("crmIntro")}
                  type="button"
                >
                  Continuar para o CRM
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "crmIntro" ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                  <ClipboardList className="size-5" />
                </div>
                <DialogTitle>CRM é memória da conversa</DialogTitle>
                <DialogDescription>
                  O CRM transforma uma boa conversa em passagem de bastão clara.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">Por que preencher o CRM?</p>
                <p className="text-sm leading-6 text-muted-foreground">
                  Durante as simulações, você vai conversar com leads virtuais e
                  registrar sinais importantes ao mesmo tempo. Esse registro mostra
                  se existe fit, qual dor foi confirmada e qual próximo passo faz sentido.
                </p>
                <p className="text-sm leading-6 text-muted-foreground">
                  Pense no CRM como cuidado com o próximo profissional do time.
                  Quanto mais claro for o registro, melhor será a continuidade da venda.
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("discCards")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button onClick={() => setOnboardingStep("leadForm")} type="button">
                  Ver formulário de lead
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "leadForm" ? (
            <>
              <DialogHeader>
                <DialogTitle>Cadastro simples de lead</DialogTitle>
                <DialogDescription>
                  Este é o tipo de informação que você vai preencher enquanto conversa.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 rounded-lg border bg-background p-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium">
                  Empresa
                  <input
                    className="h-10 rounded-md border bg-card px-3 text-sm outline-none ring-ring/40 focus:ring-2"
                    onChange={(event) => updateLeadDraft("company", event.target.value)}
                    placeholder="Nome da empresa"
                    value={leadDraft.company}
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Nome do lead
                  <input
                    className="h-10 rounded-md border bg-card px-3 text-sm outline-none ring-ring/40 focus:ring-2"
                    onChange={(event) =>
                      updateLeadDraft("contactName", event.target.value)
                    }
                    placeholder="Pessoa de contato"
                    value={leadDraft.contactName}
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Cargo ou função
                  <input
                    className="h-10 rounded-md border bg-card px-3 text-sm outline-none ring-ring/40 focus:ring-2"
                    onChange={(event) => updateLeadDraft("role", event.target.value)}
                    placeholder="Ex.: Gerente comercial"
                    value={leadDraft.role}
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Dor principal
                  <input
                    className="h-10 rounded-md border bg-card px-3 text-sm outline-none ring-ring/40 focus:ring-2"
                    onChange={(event) => updateLeadDraft("pain", event.target.value)}
                    placeholder="Problema confirmado"
                    value={leadDraft.pain}
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                  Próximo passo combinado
                  <input
                    className="h-10 rounded-md border bg-card px-3 text-sm outline-none ring-ring/40 focus:ring-2"
                    onChange={(event) => updateLeadDraft("nextStep", event.target.value)}
                    placeholder="Ex.: reunião com closer na terça-feira"
                    value={leadDraft.nextStep}
                  />
                </label>
                <p className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm leading-6 text-muted-foreground sm:col-span-2">
                  No treinamento, preencher o CRM faz parte da avaliação. A conversa
                  só vira aprendizado quando você registra evidências, não apenas impressões.
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("crmIntro")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button
                  onClick={() => setOnboardingStep("methodologyIntro")}
                  type="button"
                >
                  Continuar para metodologia
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "methodologyIntro" ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                  <ListChecks className="size-5" />
                </div>
                <DialogTitle>A Metodologia de vendas</DialogTitle>
                <DialogDescription>
                 Seu método de vendas é {salesFramework}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">Como usar a metodologia?</p>
                <p className="text-sm leading-6 text-muted-foreground">
                  O método de vendas serve como trilho. Ele ajuda você a saber
                  o que investigar, quando aprofundar e como decidir se vale avançar.
                </p>
                <p className="text-sm leading-6 text-muted-foreground">
                  Nas próximas fases, o jogo vai observar se você usa esse método
                  com naturalidade: pergunta, escuta, confirma evidências e registra
                  o que sustenta a passagem para o closer.
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("leadForm")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button
                  onClick={() => setOnboardingStep("methodologyCards")}
                  type="button"
                >
                  Ver mais
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "methodologyCards" ? (
            <>
              <DialogHeader>
                <DialogTitle>Aplicações do método</DialogTitle>
                <DialogDescription>
                  Vire os cards para revisar como conduzir a conversa pelo método {salesFramework}.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {methodologyCards.map((card) => {
                  const isFlipped = Boolean(flippedMethodologyCards[card.id]);

                  return (
                    <CardFlip
                      aria-label={card.title}
                      back={
                        <span className="grid h-full content-between gap-3 overflow-hidden">
                          <span>
                            <span className="block text-xs font-semibold uppercase text-muted-foreground">
                              {card.title}
                            </span>
                            <span className="mt-3 block font-medium leading-5">
                              Como aplicar
                            </span>
                            <span className="mt-3 block text-sm leading-5 text-muted-foreground text-balance">
                              {card.answer}
                            </span>
                          </span>
                          <span className="text-xs font-medium text-primary">
                            Clique para voltar
                          </span>
                        </span>
                      }
                      className="min-h-72 overflow-hidden"
                      data-testid="methodology-flip-card"
                      flipped={isFlipped}
                      front={
                        <span className="grid h-full content-between gap-3 overflow-hidden ">
                          <span>
                            <span className="mt-3 block font-medium leading-5 text-balance">
                              {card.prompt}
                            </span>
                          </span>
                          <span className="text-sm text-primary">Clique para virar</span>
                        </span>
                      }
                      key={card.id}
                      onFlip={() => toggleMethodologyCard(card.id)}
                    />
                  );
                })}
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("methodologyIntro")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button
                  disabled={!allMethodologyCardsReviewed}
                  onClick={openCompletionStep}
                  type="button"
                >
                  Concluir
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {onboardingStep === "completion" ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                  <Check className="size-5" />
                </div>
                <DialogTitle>Obrigado por concluir o Nível 0</DialogTitle>
                <DialogDescription>
                  Você entendeu o papel do SDR, DiSC, CRM e o {salesFramework}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 rounded-lg border bg-background p-4">
                <p className="text-sm leading-6 text-muted-foreground">
                  A partir do Nível 1, vamos aplicar simulações de leads para você treinar o que aprendeu aqui.
                  Continue com calma: pergunte antes de apresentar solução, não deixe a barra
                  da paciência do lead abaixar muito e registre evidências no CRM quando necessário.
                </p>
                <p className="text-sm leading-6 text-muted-foreground">
                  O objetivo não é acertar por sorte. É construir uma conversa
                  clara o suficiente para decidir se vale avançar ou desqualificar o lead.
                </p>
                <p className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-muted-foreground">
                  {status}
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => setOnboardingStep("methodologyCards")}
                  type="button"
                  variant="outline"
                >
                  <ArrowLeft className="size-4" />
                  Voltar
                </Button>
                <Button
                  disabled={!canCompleteFromOnboarding || isPending}
                  onClick={completeLevelZero}
                  type="button"
                >
                  {isPending ? "Concluindo..." : "Seguir para o Nível 1"}
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
