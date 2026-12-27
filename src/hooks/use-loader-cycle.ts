"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { restOfLoaderCycle } from "@/helpers/loader-cycle";

// The loader on the screen. `end` is one promise for everything that waits for it, because React asks again while it waits.
type Loader = { startedAt: number; end: Promise<void> | null };
let onScreen: Loader | null = null;

const standsStill = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const restOnScreen = () => (onScreen && !standsStill() ? restOfLoaderCycle(performance.now() - onScreen.startedAt) : 0);

// Called by the loader itself, whose animation starts when it enters the page.
export function useLoaderClock() {
  useLayoutEffect(() => {
    const own: Loader = { startedAt: performance.now(), end: null };
    onScreen = own;
    return () => { if (onScreen === own) onScreen = null; };
  }, []);
}

// When the loader on the screen finishes its trip, or null when there is none.
export function endOfLoaderCycle(): Promise<void> | null {
  if (!onScreen || standsStill()) return null;
  onScreen.end ??= new Promise((resolve) => window.setTimeout(resolve, restOnScreen()));
  return onScreen.end;
}

// For a loader shown by a state: it stays until the end of the trip that was going on when the wait was over.
export function useWholeLoader(pending: boolean): boolean {
  const [shown, setShown] = useState(pending);
  if (pending && !shown) setShown(true);
  useEffect(() => {
    if (pending || !shown) return;
    const timer = window.setTimeout(() => setShown(false), restOnScreen());
    return () => window.clearTimeout(timer);
  }, [pending, shown]);
  return shown;
}
