"use client";

import { Confetti } from "@/components/ui/confetti";

const options = {
  particleCount: 140,
  scalar: 0.95,
  spread: 76,
  origin: { y: 0.36 },
  disableForReducedMotion: true,
};

const globalOptions = {
  resize: true,
  useWorker: false,
};

export function LevelCompleteConfetti() {
  return (
    <Confetti
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-70 h-screen w-screen"
      globalOptions={globalOptions}
      options={options}
    />
  );
}
