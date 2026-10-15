"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";
import { SimulationArena } from "@/components/simulation/simulation-arena";
import { DEMO_JOURNEY_STORAGE_KEY } from "@/constants/game";
import { demoJourneySchema } from "@/lib/validation/simulation";
import type { UserJourney } from "@/types/domain";

export function LevelZeroModalExperience({ salesFramework, demoMode = false, displayName = "Demonstração" }: {
  salesFramework?: string; demoMode?: boolean; displayName?: string;
}) {
  const router = useRouter();
  const [journey, setJourney] = useState<UserJourney | null>(null);
  useEffect(() => {
    if (!demoMode) return;
    try {
      const restored = demoJourneySchema.safeParse(JSON.parse(sessionStorage.getItem(DEMO_JOURNEY_STORAGE_KEY) ?? "null"));
      if (restored.success) setJourney(restored.data);
    } catch { /* Storage unavailable: keep the deterministic onboarding. */ }
  }, [demoMode]);

  function handleComplete(nextJourney: UserJourney) {
    if (demoMode) { setJourney(nextJourney); return; }
    router.replace("/sdr?completedLevelZero=1");
    router.refresh();
  }

  if (journey) return <SimulationArena demoMode displayName={displayName} initialJourney={journey} />;
  return <LevelZeroWorkspace onComplete={handleComplete} salesFramework={salesFramework} />;
}
