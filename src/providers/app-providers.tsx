"use client";

import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider>
      {/* Mounted before the pages so toasts fired by their mount effects find it subscribed. */}
      <Toaster />
      {children}
    </TooltipProvider>
  );
}
