"use client";

import { useRef, useState, useTransition } from "react";
import { prepareLevelZeroExamplesAction } from "@/actions/onboarding";
import { LEVEL_ZERO_AI_ERROR } from "@/constants/level-zero-ai";
import type { LevelZeroExample } from "@/types/level-zero";
import type { AiUsageErrorPayload } from "@/types/ai-usage";

export function useLevelZeroExamples() {
  const [example, setExample] = useState<LevelZeroExample | null>(null);
  const [error, setError] = useState<{ message: string; canConfigure: boolean; aiUsage?: AiUsageErrorPayload } | null>(null);
  const [isLoading, startTransition] = useTransition();
  const inFlight = useRef(false);

  function prepare() {
    if (inFlight.current || example) return;
    inFlight.current = true;
    setError(null);
    startTransition(async () => {
      try {
        const result = await prepareLevelZeroExamplesAction();
        if (result.ok) setExample(result.example);
        else setError({ message: result.error, canConfigure: Boolean(result.canConfigure), aiUsage: result.aiUsage });
      } catch {
        setError({ message: LEVEL_ZERO_AI_ERROR, canConfigure: false });
      } finally {
        inFlight.current = false;
      }
    });
  }

  return { example, error: error?.message, canConfigure: error?.canConfigure, aiUsage: error?.aiUsage, isLoading, prepare };
}
