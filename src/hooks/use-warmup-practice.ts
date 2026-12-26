"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { submitWarmupAction } from "@/actions/game";
import { WARMUPS, WARMUP_VERSION } from "@/constants/warmups";
import type { UserJourney } from "@/types/domain";
import type { WarmupLevel, WarmupQuestion, WarmupResult } from "@/types/warmup";

const WARMUP_TOAST_ID = "warmup-result";
const CHECK_FAILURE = "Não foi possível conferir a resposta agora. Sua escolha continua marcada. Tente de novo.";

export type WarmupPractice = ReturnType<typeof useWarmupPractice>;

// One situation at a time. The server grades every answer given so far, so the last right one also completes the warmup.
// Level two passes its company situations; the other levels use the fixed warmup.
export function useWarmupPractice(journey: UserJourney, onJourneyChanged: (journey: UserJourney) => void, situations?: WarmupQuestion[]) {
  const questions = situations ?? WARMUPS[journey.currentLevel as WarmupLevel];
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<Extract<WarmupResult, { ok: true }> | null>(null);
  const [isChecked, setIsChecked] = useState(false);
  const [isChecking, startTransition] = useTransition();
  const question = questions[index];
  const answer = answers[question.id] ?? "";
  const wrongIds = new Set(graded ? graded.grade.incorrectIds : questions.map(({ id }) => id));
  const isCorrect = isChecked && !wrongIds.has(question.id);

  function choose(value: string) {
    setAnswers((current) => ({ ...current, [question.id]: value }));
    setIsChecked(false);
  }
  function check() {
    if (isChecking || !answer) return;
    startTransition(async () => {
      try {
        const result = await submitWarmupAction({ levelId: journey.currentLevel, expectedJourneyVersion: journey.version, version: WARMUP_VERSION, answers });
        if (!result.ok) {
          toast.error(result.error, { id: WARMUP_TOAST_ID });
          if (result.journey) onJourneyChanged(result.journey);
          return;
        }
        setGraded(result);
        setIsChecked(true);
        if (result.grade.complete) onJourneyChanged(result.journey);
      } catch {
        toast.error(CHECK_FAILURE, { id: WARMUP_TOAST_ID });
      }
    });
  }
  function next() {
    const following = questions.findIndex(({ id }) => wrongIds.has(id));
    if (following < 0) return;
    setIndex(following);
    setIsChecked(false);
  }

  return {
    question, index, answer, isChecked, isCorrect, isChecking,
    isComplete: isChecked && Boolean(graded?.grade.complete),
    explanation: isChecked ? graded?.explanations[question.id] : undefined,
    progress: questions.map(({ id }) => ({ id, resolved: !wrongIds.has(id) })),
    questions, choose, check, next,
  };
}
