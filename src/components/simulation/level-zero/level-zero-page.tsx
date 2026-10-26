"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { FoundationLesson } from "@/components/simulation/level-zero/foundation-lessons";
import { LearningCards } from "@/components/simulation/level-zero/learning-cards";
import { FoundationCrm } from "@/components/simulation/level-zero/foundation-crm";
import {
  FoundationPractice,
  FoundationPracticeActions,
} from "@/components/simulation/level-zero/foundation-practice";
import {
  FoundationCompletion,
  FoundationCompletionActions,
} from "@/components/simulation/level-zero/foundation-completion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEVEL_ZERO_STEPS, LEVEL_ZERO_TABS } from "@/constants/level-zero";
import { cn } from "@/lib/utils";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { LevelZeroNextLevelAction, LevelZeroStep } from "@/types/level-zero";

type FoundationPageProps = {
  progress: LevelZeroProgress;
  onExitReview?: () => void;
  reviewReturnLabel?: string;
  nextLevelAction?: LevelZeroNextLevelAction;
};

export function LevelZeroPage({
  progress,
  onExitReview,
  reviewReturnLabel = "Voltar à arena",
  nextLevelAction,
}: FoundationPageProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const activeTab = LEVEL_ZERO_TABS.find((tab) =>
    tab.steps.some((step) => step === progress.step),
  )!;
  const caseReady =
    progress.step === "leadForm" && Boolean(progress.crmExample);
  const questionIndex =
    progress.step === "practice" ? progress.practice.index : -1;
  const isExplanation = ["sdr", "disc", "crmIntro"].includes(progress.step);
  const isCrm = progress.step === "leadForm";
  useEffect(() => {
    contentRef.current
      ?.querySelector<HTMLElement>("h2, [aria-pressed]")
      ?.focus();
  }, [progress.step, caseReady, questionIndex]);

  return (
    <section className="flex w-full min-w-0 flex-1 flex-col gap-6">
      <PageHeading title="Nível 0 · Fundamentos" />
      <Tabs
        value={activeTab.value}
        onValueChange={(value) => progress.setStep(value as LevelZeroStep)}
        className="flex-1 gap-6"
      >
        <TabsList aria-label="Fundamentos de pré-vendas" variant="segmented">
          {LEVEL_ZERO_TABS.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              disabled={!isTabAvailable(tab.value, progress)}
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent
          value={activeTab.value}
          className="flex min-w-0 flex-col data-[state=active]:animate-none"
        >
          <Card
            variant="lesson"
            className={cn(
              "w-full [--card-spacing:20px] sm:[--card-spacing:32px]",
              isExplanation &&
                "h-auto min-h-(--simulation-panel-height) lg:[--card-spacing:80px]",
              isCrm &&
                "h-auto min-h-(--simulation-panel-height) sm:[--card-spacing:24px] lg:h-(--simulation-panel-height) lg:min-h-0 lg:[--simulation-panel-height:calc(100svh-var(--simulation-panel-offset,272px))]",
            )}
          >
            <CardContent className="min-h-0 pt-(--card-spacing)">
              {isExplanation || isCrm ? (
                <div
                  ref={contentRef}
                  className={cn(
                    "flex min-w-0 flex-1 flex-col px-(--card-spacing) pb-(--card-spacing)",
                    isCrm && "min-h-0",
                  )}
                  role="region"
                  aria-label="Conteúdo dos fundamentos"
                >
                  <FoundationContent progress={progress} />
                </div>
              ) : (
                <ScrollArea
                  key={`${progress.step}:${questionIndex}`}
                  className="min-h-0 w-full flex-1"
                  role="region"
                  aria-label="Conteúdo dos fundamentos"
                >
                  <div
                    ref={contentRef}
                    className="flex min-h-full min-w-0 flex-col px-(--card-spacing) pb-6"
                  >
                    <FoundationContent progress={progress} nextLevelAction={nextLevelAction ?? (onExitReview ? undefined : { onAdvance: progress.complete, isPending: progress.isPending, error: null })} />
                  </div>
                </ScrollArea>
              )}
            </CardContent>
            <CardFooter
              className={cn(
                "shrink-0 py-5 sm:py-8",
                isExplanation && "sm:py-6",
                isCrm && "sm:py-5",
              )}
            >
              <FoundationActions
                progress={progress}
                onExitReview={onExitReview}
                reviewReturnLabel={reviewReturnLabel}
              />
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  );
}

function isTabAvailable(step: LevelZeroStep, progress: LevelZeroProgress) {
  if (LEVEL_ZERO_STEPS.indexOf(step) > progress.furthestStepIndex) return false;
  if (step === "methodologyCards") return progress.allFlashcardsReviewed;
  if (step === "crmIntro")
    return progress.allFlashcardsReviewed && progress.allMethodologyCardsReviewed;
  if (step === "practice")
    return (
      progress.allFlashcardsReviewed &&
      progress.crmComplete &&
      progress.allMethodologyCardsReviewed
    );
  return true;
}

function FoundationContent({ progress, nextLevelAction }: Pick<FoundationPageProps, "progress" | "nextLevelAction">) {
  switch (progress.step) {
    case "discCards":
      return (
        <div className="flex flex-1 flex-col gap-6">
          <LearningCards
            cards={progress.discCards}
            flipped={progress.flippedDiscCards}
            onFlip={progress.toggleDiscCard}
          />
        </div>
      );
    case "methodologyCards":
      return (
        <div className="flex flex-1 flex-col gap-6">
          <LearningCards
            cards={progress.methodologyCards}
            flipped={progress.flippedMethodologyCards}
            onFlip={progress.toggleMethodologyCard}
          />
        </div>
      );
    case "leadForm":
      return <FoundationCrm progress={progress} />;
    case "practice":
      return <FoundationPractice progress={progress} />;
    case "completion":
      return <FoundationCompletion progress={progress} nextLevelAction={nextLevelAction} />;
    default:
      return <FoundationLesson step={progress.step} />;
  }
}

function FoundationActions({
  progress,
  onExitReview,
  reviewReturnLabel,
}: FoundationPageProps) {
  if (progress.step === "practice")
    return <FoundationPracticeActions progress={progress} />;
  if (progress.step === "completion")
    return (
      <FoundationCompletionActions
        progress={progress}
        onExitReview={onExitReview}
        reviewReturnLabel={reviewReturnLabel}
      />
    );
  if (progress.step === "leadForm" && !progress.crmExample)
    return (
      <Button variant="link" onClick={() => progress.setStep("crmIntro")}>
        <ArrowLeft data-icon="inline-start" />
        Voltar à explicação
      </Button>
    );
  const index = LEVEL_ZERO_STEPS.indexOf(progress.step);
  const canAdvance: Partial<Record<LevelZeroStep, boolean>> = {
    discCards: progress.allFlashcardsReviewed,
    leadForm: progress.crmComplete,
    methodologyCards: progress.allMethodologyCardsReviewed,
  };
  return (
    <>
      {index === 0 && onExitReview && (
        <Button
          aria-label="Sair da revisão"
          variant="link"
          onClick={onExitReview}
        >
          <ArrowLeft data-icon="inline-start" />
          {reviewReturnLabel}
        </Button>
      )}
      {index > 0 && (
        <Button
          variant="link"
          onClick={() => progress.setStep(LEVEL_ZERO_STEPS[index - 1])}
        >
          <ArrowLeft data-icon="inline-start" />
          Voltar
        </Button>
      )}
      <Button
        className="ml-auto"
        disabled={canAdvance[progress.step] === false}
        onClick={() => progress.setStep(LEVEL_ZERO_STEPS[index + 1])}
      >
        Avançar
        <ArrowRight data-icon="inline-end" />
      </Button>
    </>
  );
}
