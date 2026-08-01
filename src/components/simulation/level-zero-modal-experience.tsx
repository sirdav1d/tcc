"use client";

import { useRouter } from "next/navigation";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";

export function LevelZeroModalExperience({
  salesFramework,
}: {
  salesFramework?: string;
}) {
  const router = useRouter();

  function handleComplete() {
    router.replace("/sdr?completedLevelZero=1");
    router.refresh();
  }

  return (
    <LevelZeroWorkspace
      onComplete={handleComplete}
      salesFramework={salesFramework}
    />
  );
}
