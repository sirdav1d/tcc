import { LEVEL_ZERO_LEAD_FIELDS, LEVEL_ZERO_MATCHES } from "@/constants/level-zero";
import { MAX_CRM_FIELD_LENGTH, MIN_LEARNING_CRM_FIELD_LENGTH } from "@/constants/game";
import type { LevelZeroLeadDraft } from "@/types/level-zero";

export function scoreLevelZeroMatches(answers: Record<string, string>) {
  return LEVEL_ZERO_MATCHES.filter((question) => answers[question.id] === question.answer).length;
}

export function hasReviewedLearningCards(reviewedIds: string[], cards: ReadonlyArray<{ id: string }>) {
  const reviewed = new Set(reviewedIds);
  return reviewed.size === cards.length && cards.every((card) => reviewed.has(card.id));
}

export function isLevelZeroCrmComplete(draft: LevelZeroLeadDraft) {
  return LEVEL_ZERO_LEAD_FIELDS.every(({ field }) => isLevelZeroCrmValueValid(draft[field]));
}

export function isLevelZeroCrmValueValid(value: string) {
  const length = value.trim().length;
  return length >= MIN_LEARNING_CRM_FIELD_LENGTH && length <= MAX_CRM_FIELD_LENGTH;
}
