"use client";

import { useRef, useState, useTransition, type RefObject } from "react";
import { completeLevelZeroAction } from "@/actions/game";
import {
  buildLevelZeroMethodologyCards,
  LEVEL_ZERO_FLASHCARDS,
  LEVEL_ZERO_MATCHES,
} from "@/helpers/game/level-zero";
import type { UserJourney } from "@/types/domain";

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

const methodologyCards = buildLevelZeroMethodologyCards();
const initialLeadDraft: LeadDraft = {
  company: "",
  contactName: "",
  role: "",
  pain: "",
  nextStep: "",
};

export function useLevelZeroProgress(onComplete: (journey: UserJourney) => void) {
  const sessionIdRef = useRef<string | null>(null);
  const [step, setStep] = useState<OnboardingStep>("sdr");
  const [flippedDiscCards, setFlippedDiscCards] = useState<Record<string, boolean>>({});
  const [reviewedDiscCards, setReviewedDiscCards] = useState<Record<string, boolean>>({});
  const [flippedMethodologyCards, setFlippedMethodologyCards] = useState<Record<string, boolean>>({});
  const [reviewedMethodologyCards, setReviewedMethodologyCards] = useState<Record<string, boolean>>({});
  const [leadDraft, setLeadDraft] = useState<LeadDraft>(initialLeadDraft);
  const [status, setStatus] = useState("Você pode voltar aqui e revisar os fundamentos quando quiser.");
  const [showCompletionConfetti, setShowCompletionConfetti] = useState(false);
  const [isPending, startTransition] = useTransition();
  const allFlashcardsReviewed = hasReviewedAll(reviewedDiscCards, LEVEL_ZERO_FLASHCARDS.length);
  const allMethodologyCardsReviewed = hasReviewedAll(
    reviewedMethodologyCards,
    methodologyCards.length
  );
  const canComplete = allFlashcardsReviewed && allMethodologyCardsReviewed;

  function toggleDiscCard(cardId: string) {
    setReviewedDiscCards((current) => ({ ...current, [cardId]: true }));
    setFlippedDiscCards((current) => ({ ...current, [cardId]: !current[cardId] }));
  }

  function toggleMethodologyCard(cardId: string) {
    setReviewedMethodologyCards((current) => ({ ...current, [cardId]: true }));
    setFlippedMethodologyCards((current) => ({ ...current, [cardId]: !current[cardId] }));
  }

  function updateLeadDraft(field: keyof LeadDraft, value: string) {
    setLeadDraft((current) => ({ ...current, [field]: value }));
  }

  function openCompletionStep() {
    setShowCompletionConfetti(true);
    setStep("completion");
  }

  function complete() {
    if (!canComplete || isPending) {
      setStatus("Revise os perfis DiSC e os cards da metodologia antes de avançar.");
      return;
    }

    startTransition(async () => {
      const result = await completeLevelZeroAction({
        action: "complete-level-zero",
        sessionId: getOrCreateSessionId(sessionIdRef),
        flashcardsReviewed: LEVEL_ZERO_FLASHCARDS.length,
        matchScore: LEVEL_ZERO_MATCHES.length,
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
    allFlashcardsReviewed,
    allMethodologyCardsReviewed,
    canComplete,
    complete,
    flippedDiscCards,
    flippedMethodologyCards,
    isPending,
    leadDraft,
    methodologyCards,
    openCompletionStep,
    setStep,
    showCompletionConfetti,
    status,
    step,
    toggleDiscCard,
    toggleMethodologyCard,
    updateLeadDraft,
  };
}

export type LevelZeroProgress = ReturnType<typeof useLevelZeroProgress>;

function getOrCreateSessionId(sessionIdRef: RefObject<string | null>) {
  if (!sessionIdRef.current) sessionIdRef.current = crypto.randomUUID();
  return sessionIdRef.current;
}

function hasReviewedAll(reviewed: Record<string, boolean>, total: number) {
  return Object.values(reviewed).filter(Boolean).length === total;
}
