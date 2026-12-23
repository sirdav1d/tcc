"use client";

import { LevelCompleteConfetti } from "@/components/simulation/level-complete-confetti";
import { OnboardingDialog } from "@/components/simulation/level-zero/onboarding-dialog";
import { LevelZeroPage } from "@/components/simulation/level-zero/level-zero-page";
import { Dialog } from "@/components/ui/dialog";
import { useLevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { UserJourney } from "@/types/domain";
import type { LevelZeroNextLevelAction } from "@/types/level-zero";

type LevelZeroWorkspaceProps = {
  onComplete: (journey: UserJourney) => void;
  onExitReview?: () => void;
  presentation?: "dialog" | "page";
  reviewReturnLabel?: string;
  nextLevelAction?: LevelZeroNextLevelAction;
};

export function LevelZeroWorkspace({
  onComplete,
  onExitReview,
  presentation = "dialog",
  reviewReturnLabel,
  nextLevelAction,
}: LevelZeroWorkspaceProps) {
  const progress = useLevelZeroProgress(onComplete);

  return (
    <>
      {progress.showCompletionConfetti ? <LevelCompleteConfetti /> : null}
      {presentation === "page" ? <LevelZeroPage progress={progress} onExitReview={onExitReview} reviewReturnLabel={reviewReturnLabel} nextLevelAction={nextLevelAction} /> : <Dialog open onOpenChange={(open) => { if (!open) onExitReview?.(); }}>
        <OnboardingDialog progress={progress} onExitReview={onExitReview} />
      </Dialog>}
    </>
  );
}
