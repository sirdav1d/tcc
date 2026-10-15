"use client";

import { useRef, useState, useTransition, type RefObject } from "react";
import { completeLevelZeroAction } from "@/actions/game";
import {
  LEVEL_ZERO_METHODOLOGY_CARDS,
  LEVEL_ZERO_FLASHCARDS,
  LEVEL_ZERO_MATCHES,
} from "@/constants/level-zero";
import { isLevelZeroCrmComplete } from "@/helpers/game/level-zero";
import { buildLevelZeroMaterial } from "@/helpers/game/level-zero-examples";
import { useLearningCardReview } from "@/hooks/use-learning-card-review";
import { useLevelZeroExamples } from "@/hooks/use-level-zero-examples";
import { useLevelZeroPractice } from "@/hooks/use-level-zero-practice";
import type { UserJourney } from "@/types/domain";
import type { LevelZeroLeadDraft } from "@/types/level-zero";

type OnboardingStep =
  | "sdr"
  | "disc"
  | "discCards"
  | "crmIntro"
  | "leadForm"
  | "methodologyIntro"
  | "methodologyCards"
  | "practice"
  | "completion";

const initialLeadDraft: LevelZeroLeadDraft = {
  company: "",
  contactName: "",
  authority: "",
  pain: "",
  budget: "",
  timing: "",
  nextStep: "",
};

export function useLevelZeroProgress(onComplete: (journey: UserJourney) => void) {
  const [step, setStep] = useState<OnboardingStep>("sdr");
  const examples = useLevelZeroExamples();
  const material = examples.example ? buildLevelZeroMaterial(examples.example) : null;
  const sessionIdRef = useRef<string | null>(null);
  const discReview = useLearningCardReview(LEVEL_ZERO_FLASHCARDS);
  const methodologyReview = useLearningCardReview(LEVEL_ZERO_METHODOLOGY_CARDS);
  const [leadEdits, setLeadEdits] = useState<Partial<LevelZeroLeadDraft>>({});
  const leadDraft = { ...(material?.crmDraft ?? initialLeadDraft), ...leadEdits };
  const questions = material?.questions ?? LEVEL_ZERO_MATCHES;
  const practice = useLevelZeroPractice(questions);
  const [status, setStatus] = useState("Você pode voltar aqui e revisar os fundamentos quando quiser.");
  const [showCompletionConfetti, setShowCompletionConfetti] = useState(false);
  const [isPending, startTransition] = useTransition();
  const crmComplete = isLevelZeroCrmComplete(leadDraft);
  const canComplete = discReview.allReviewed && methodologyReview.allReviewed && crmComplete && practice.complete;

  function updateLeadDraft(field: keyof LevelZeroLeadDraft, value: string) {
    setLeadEdits((current) => ({ ...current, [field]: value }));
  }

  function openCompletionStep() {
    if (!canComplete) return;
    setShowCompletionConfetti(true);
    setStep("completion");
  }

  function complete() {
    if (!canComplete || isPending) {
      setStatus("Revise os cards, preencha o CRM e confira as respostas da prática antes de avançar.");
      return;
    }

    startTransition(async () => {
      const result = await completeLevelZeroAction({
        action: "complete-level-zero",
        sessionId: getOrCreateSessionId(sessionIdRef),
        reviewedDiscCards: discReview.reviewedIds,
        reviewedMethodologyCards: methodologyReview.reviewedIds,
        answers: practice.answers,
        leadDraft,
      });

      if (!result.ok) {
        setStatus(result.error);
        return;
      }

      setStatus("Nível 0 concluído.");
      onComplete(result.journey);
    });
  }

  return {
    examples,
    discCards: material?.discCards ?? LEVEL_ZERO_FLASHCARDS,
    questions,
    practice,
    crmExample: material?.crmDraft,
    allFlashcardsReviewed: discReview.allReviewed,
    allMethodologyCardsReviewed: methodologyReview.allReviewed,
    crmComplete,
    canComplete,
    complete,
    flippedDiscCards: discReview.flipped,
    flippedMethodologyCards: methodologyReview.flipped,
    isPending,
    leadDraft,
    methodologyCards: material?.methodologyCards ?? LEVEL_ZERO_METHODOLOGY_CARDS,
    openCompletionStep,
    setStep,
    showCompletionConfetti,
    status,
    step,
    toggleDiscCard: discReview.toggle,
    toggleMethodologyCard: methodologyReview.toggle,
    updateLeadDraft,
  };
}

export type LevelZeroProgress = ReturnType<typeof useLevelZeroProgress>;

function getOrCreateSessionId(sessionIdRef: RefObject<string | null>) {
  if (!sessionIdRef.current) sessionIdRef.current = crypto.randomUUID();
  return sessionIdRef.current;
}
