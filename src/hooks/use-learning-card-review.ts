"use client";

import { useState } from "react";
import { hasReviewedLearningCards } from "@/helpers/game/level-zero";
import type { LearningCard } from "@/types/level-zero";

export function useLearningCardReview(cards: LearningCard[]) {
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});

  function toggle(id: string) {
    if (!cards.some((card) => card.id === id)) return;
    setReviewedIds((current) => current.includes(id) ? current : [...current, id]);
    setFlipped((current) => ({ ...current, [id]: !current[id] }));
  }

  return { reviewedIds, flipped, toggle, allReviewed: hasReviewedLearningCards(reviewedIds, cards) };
}
