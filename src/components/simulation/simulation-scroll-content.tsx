import type { ReactNode } from "react";
import { CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export function SimulationScrollContent({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  return <CardContent>
    {/* Radix sets display: table inline on the viewport child; the content only fills the height as flex, so it needs !important. */}
    <ScrollArea className="min-h-0 w-full flex-1 [&_[data-slot=scroll-area-viewport]>div]:flex! [&_[data-slot=scroll-area-viewport]>div]:min-h-full [&_[data-slot=scroll-area-viewport]>div]:flex-col" role="region" aria-label={label}>
      <div className={cn("flex min-h-full flex-1 flex-col gap-5 px-(--card-spacing) pb-5", className)}>{children}</div>
    </ScrollArea>
  </CardContent>;
}
