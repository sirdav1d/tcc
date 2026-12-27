"use client";

import { use, type ReactNode } from "react";
import { endOfLoaderCycle } from "@/hooks/use-loader-cycle";

// Holds what has just loaded until the loader on the screen finishes its trip. React keeps the loader while this waits. In the first HTML of a
// page nothing runs in the browser yet, so the server waits instead, with `documentReady`.
export function AfterLoader({ documentReady, children }: { documentReady?: Promise<void>; children: ReactNode }) {
  const ready = typeof window === "undefined" ? documentReady : endOfLoaderCycle();
  if (ready) use(ready);
  return children;
}
