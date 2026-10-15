"use client";

import { CompletionStep } from "@/components/simulation/level-zero/completion-step";
import { CrmStep } from "@/components/simulation/level-zero/crm-step";
import { DiscCardsStep } from "@/components/simulation/level-zero/disc-cards-step";
import { MethodologyStep } from "@/components/simulation/level-zero/methodology-step";
import { PracticeStep } from "@/components/simulation/level-zero/practice-step";
import { DialogContent } from "@/components/ui/dialog";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

type OnboardingDialogProps = {
  progress: LevelZeroProgress;
  onExitReview?: () => void;
};

export function OnboardingDialog({ progress, onExitReview }: OnboardingDialogProps) {
  return (
    <DialogContent
      {...(progress.step === "discCards" ? { "aria-describedby": undefined } : {})}
      className={`max-h-[calc(100dvh-2rem)] overflow-y-auto ${progress.step === "leadForm" ? "sm:max-w-5xl" : "sm:max-w-2xl"}`}
      key={progress.step === "practice" ? `practice-${progress.practice.index}` : progress.step === "leadForm" && !progress.crmExample ? "crmLoading" : progress.step}
      onOpenAutoFocus={focusInstructionStart}
      onEscapeKeyDown={(event) => { if (!onExitReview) event.preventDefault(); }}
      onInteractOutside={(event) => event.preventDefault()}
      showCloseButton={Boolean(onExitReview)}
    >
      <OnboardingStepContent progress={progress} onExitReview={onExitReview} />
    </DialogContent>
  );
}

function focusInstructionStart(event: Event) {
  const content = event.currentTarget as HTMLElement;
  const heading = content.querySelector<HTMLElement>("[data-slot='dialog-title']");
  if (!heading) return;
  event.preventDefault();
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  content.scrollTop = 0;
}

function OnboardingStepContent({ progress, onExitReview }: OnboardingDialogProps) {
  if (["sdr", "disc", "discCards"].includes(progress.step)) {
    return <DiscCardsStep progress={progress} />;
  }

  if (["crmIntro", "leadForm"].includes(progress.step)) {
    return <CrmStep progress={progress} />;
  }

  if (["methodologyIntro", "methodologyCards"].includes(progress.step)) {
    return <MethodologyStep progress={progress} />;
  }

  if (progress.step === "practice") return <PracticeStep progress={progress} />;
  return <CompletionStep progress={progress} onExitReview={onExitReview} />;
}
