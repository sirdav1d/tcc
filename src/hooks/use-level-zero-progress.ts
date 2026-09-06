"use client";

import { useRef, useState, useTransition, type RefObject } from "react";
import { completeLevelZeroAction } from "@/actions/game";
import {
  LEVEL_ZERO_METHODOLOGY_CARDS,
  LEVEL_ZERO_FLASHCARDS,
  LEVEL_ZERO_MATCHES,
} from "@/constants/level-zero";
import { isLevelZeroCrmComplete, scoreLevelZeroMatches } from "@/helpers/game/level-zero";
import { buildLevelZeroMaterial } from "@/helpers/game/level-zero-examples";
import { useLearningCardReview } from "@/hooks/use-learning-card-review";
import { useLevelZeroExamples } from "@/hooks/use-level-zero-examples";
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
  const examples = useLevelZeroExamples();
  const material = examples.example ? buildLevelZeroMaterial(examples.example) : null;
  const sessionIdRef = useRef<string | null>(null);
  const [step, setStep] = useState<OnboardingStep>("sdr");
  const discReview = useLearningCardReview(LEVEL_ZERO_FLASHCARDS);
  const methodologyReview = useLearningCardReview(LEVEL_ZERO_METHODOLOGY_CARDS);
  const [leadDraft, setLeadDraft] = useState<LevelZeroLeadDraft>(initialLeadDraft);
  const [practice, setPractice] = useState<{ answers: Record<string, string>; checked: boolean }>({ answers: {}, checked: false });
  const [status, setStatus] = useState("Você pode voltar aqui e revisar os fundamentos quando quiser.");
  const [showCompletionConfetti, setShowCompletionConfetti] = useState(false);
  const [isPending, startTransition] = useTransition();
  const crmComplete = isLevelZeroCrmComplete(leadDraft);
  const matchScore = scoreLevelZeroMatches(practice.answers);
  const canComplete = discReview.allReviewed && methodologyReview.allReviewed && crmComplete && practice.checked && matchScore === LEVEL_ZERO_MATCHES.length;

  function updateAnswer(id: string, value: string) {
    setPractice((current) => ({ answers: { ...current.answers, [id]: value }, checked: false }));
  }

  function checkAnswers() {
    setPractice((current) => ({ ...current, checked: true }));
  }

  function updateLeadDraft(field: keyof LevelZeroLeadDraft, value: string) {
    setLeadDraft((current) => ({ ...current, [field]: value }));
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
    questions: material?.questions ?? LEVEL_ZERO_MATCHES,
    crmExcerpts: material?.crmExcerpts,
    allFlashcardsReviewed: discReview.allReviewed,
    allMethodologyCardsReviewed: methodologyReview.allReviewed,
    answers: practice.answers,
    answersChecked: practice.checked,
    checkAnswers,
    crmComplete,
    matchScore,
    updateAnswer,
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
