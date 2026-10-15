"use client";

import { useState } from "react";
import type { LearningQuestion } from "@/types/level-zero";

export function useLevelZeroPractice(questions: LearningQuestion[]) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [index, setIndex] = useState(0);
  const question = questions[index];
  const isChecked = Boolean(checked[question.id]);
  const correct = answers[question.id] === question.answer;
  const hasAnswer = question.options.some(option => option.value === answers[question.id]);
  const canAdvance = isChecked && correct;
  const isLast = index === questions.length - 1;
  const complete = questions.every(item => checked[item.id] && answers[item.id] === item.answer);

  function updateAnswer(id: string, value: string) {
    setAnswers(current => ({ ...current, [id]: value }));
    setChecked(current => ({ ...current, [id]: false }));
  }

  function checkAnswer() {
    if (hasAnswer) setChecked(current => ({ ...current, [question.id]: true }));
  }

  function next() {
    if (canAdvance && !isLast) setIndex(index + 1);
  }

  function previous() {
    setIndex(current => Math.max(0, current - 1));
  }

  return { answers, checked, index, question, isChecked, correct, hasAnswer, canAdvance, isLast, complete, updateAnswer, checkAnswer, next, previous };
}
