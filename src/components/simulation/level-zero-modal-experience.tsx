"use client";

import { SIMULATOR_PATH } from "@/constants/simulation";
import { useRouter } from "next/navigation";
import { LevelZeroWorkspace } from "@/components/simulation/level-zero-workspace";

export function LevelZeroModalExperience() {
  const router = useRouter();

  function handleComplete() {
    router.replace(`${SIMULATOR_PATH}?completedLevelZero=1`);
    router.refresh();
  }

  return (
    <LevelZeroWorkspace
      onComplete={handleComplete}
    />
  );
}
