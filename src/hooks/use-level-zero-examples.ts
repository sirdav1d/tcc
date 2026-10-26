"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { prepareLevelZeroExamplesAction } from "@/actions/onboarding";
import { LEVEL_ZERO_AI_ERROR } from "@/constants/level-zero-ai";
import type { LevelZeroExample, LevelZeroExampleResult } from "@/types/level-zero";
import type { AiUsageErrorPayload } from "@/types/ai-usage";

export function useLevelZeroExamples() {
  const [example, setExample] = useState<LevelZeroExample | null>(null);
  const [error, setError] = useState<{ message: string; code?: Extract<LevelZeroExampleResult, { ok: false }>["code"]; canConfigure: boolean; aiUsage?: AiUsageErrorPayload } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const inFlight = useRef(false);

  const load = useCallback(() => {
    if (inFlight.current || example) return;
    inFlight.current = true;
    void prepareLevelZeroExamplesAction().then((result) => {
      if (result.ok) setExample(result.example);
      else setError({ message: result.error, code: result.code, canConfigure: Boolean(result.canConfigure), aiUsage: result.aiUsage });
    }).catch(() => {
      setError({ message: LEVEL_ZERO_AI_ERROR, canConfigure: false });
    }).finally(() => {
      inFlight.current = false;
      setIsLoading(false);
    });
  }, [example]);

  useEffect(() => { void load(); }, [load]);

  function prepare() {
    if (inFlight.current || example) return;
    setError(null);
    setIsLoading(true);
    void load();
  }

  return { example, error: error?.message, code: error?.code, canConfigure: error?.canConfigure, aiUsage: error?.aiUsage, isLoading, prepare };
}
