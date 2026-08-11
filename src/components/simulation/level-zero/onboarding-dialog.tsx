"use client";

import { CompletionStep } from "@/components/simulation/level-zero/completion-step";
import { CrmStep } from "@/components/simulation/level-zero/crm-step";
import { DiscCardsStep } from "@/components/simulation/level-zero/disc-cards-step";
import { MethodologyStep } from "@/components/simulation/level-zero/methodology-step";
import { DialogContent } from "@/components/ui/dialog";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function OnboardingDialog({ progress, salesFramework }: { progress: LevelZeroProgress; salesFramework: string }) {
  return (
    <DialogContent
      className="overflow-y-auto sm:max-w-2xl"
      onEscapeKeyDown={(event) => event.preventDefault()}
      onInteractOutside={(event) => event.preventDefault()}
      showCloseButton={false}
    >
      <OnboardingStepContent progress={progress} salesFramework={salesFramework} />
    </DialogContent>
  );
}

function OnboardingStepContent({ progress, salesFramework }: { progress: LevelZeroProgress; salesFramework: string }) {
  if (["sdr", "disc", "discCards"].includes(progress.step)) {
    return <DiscCardsStep progress={progress} />;
  }

  if (["crmIntro", "leadForm"].includes(progress.step)) {
    return <CrmStep progress={progress} />;
  }

  if (["methodologyIntro", "methodologyCards"].includes(progress.step)) {
    return <MethodologyStep progress={progress} salesFramework={salesFramework} />;
  }

  return <CompletionStep progress={progress} salesFramework={salesFramework} />;
}
