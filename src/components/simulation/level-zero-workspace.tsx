"use client";

import { OnboardingDialog } from "@/components/simulation/level-zero/onboarding-dialog";
import { LevelZeroPage } from "@/components/simulation/level-zero/level-zero-page";
import { Confetti } from "@/components/ui/confetti";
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
  onExitReview,
  presentation = "dialog",
  reviewReturnLabel,
  nextLevelAction,
}: LevelZeroWorkspaceProps) {
  const progress = useLevelZeroProgress(onComplete);

  return (
    <>
      {progress.showCompletionConfetti ? (
        <Confetti
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-70 h-screen w-screen"
          globalOptions={completionConfettiGlobalOptions}
          options={completionConfettiOptions}
        />
      ) : null}
      {presentation === "page" ? <LevelZeroPage progress={progress} onExitReview={onExitReview} reviewReturnLabel={reviewReturnLabel} nextLevelAction={nextLevelAction} /> : <Dialog open onOpenChange={(open) => { if (!open) onExitReview?.(); }}>
        <OnboardingDialog progress={progress} onExitReview={onExitReview} />
      </Dialog>}
    </>
  );
}
