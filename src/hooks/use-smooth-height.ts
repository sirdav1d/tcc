"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

const DURATION_MS = 500;
// The curve of a sheet: it leaves gently, because the conversation above moves with it.
const EASING = "cubic-bezier(0.32, 0.72, 0, 1)";

// When what is inside changes, the box goes from the height it had to the new one. Without it the message field was gone in one frame, the
// conversation fell to the bottom and only then the drawer came up. A change in the middle starts from the height of that moment.
export function useSmoothHeight<Element extends HTMLElement>(change: unknown) {
  const boxRef = useRef<Element>(null);
  const height = useRef<number | null>(null);
  const previous = useRef(change);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { height.current = box.offsetHeight; });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (previous.current === change) return;
    previous.current = change;
    if (!box?.animate || height.current === null || reducedMotion) return;
    for (const running of box.getAnimations()) running.cancel();
    box.animate([{ height: `${height.current}px` }, { height: `${box.offsetHeight}px` }], { duration: DURATION_MS, easing: EASING });
  }, [change, reducedMotion]);
  return boxRef;
}
