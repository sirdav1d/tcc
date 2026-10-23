"use client";

import { TypingAnimation } from "@/components/ui/typing-animation";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

const TITLE_CHARACTER_INTERVAL_MS = 16;

export function AnimatedPageTitle({ title }: { title: string }) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) return <>{title}</>;
  return <span aria-hidden="true" className="inline-grid max-w-full">
    <span className="invisible col-start-1 row-start-1">{title}</span>
    <TypingAnimation data-slot="page-title-text" className="col-start-1 row-start-1 leading-[inherit]" duration={TITLE_CHARACTER_INTERVAL_MS} startOnView={false} showCursor={false}>{title}</TypingAnimation>
  </span>;
}
