"use client";

import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function OverviewHelp({ children, label = "Sobre a visão geral" }: { children: React.ReactNode; label?: string }) {
  return <TooltipProvider><Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="size-7" aria-label={label}><Info aria-hidden="true" /></Button></TooltipTrigger><TooltipContent className="max-w-64">{children}</TooltipContent></Tooltip></TooltipProvider>;
}
