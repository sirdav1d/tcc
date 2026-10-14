"use client";

import * as React from "react";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

type CardFlipProps = Omit<React.ComponentProps<"button">, "children" | "onClick"> & {
  back?: React.ReactNode;
  flipped?: boolean;
  front?: React.ReactNode;
  onFlip?: () => void;
};

export default function CardFlip({
  "aria-label": ariaLabel = "Virar card",
  back,
  className,
  flipped = false,
  front,
  onFlip,
  ...props
}: CardFlipProps) {
  return (
    <button
      aria-label={ariaLabel}
      aria-pressed={flipped}
      className={cn(
        "group h-full min-h-40 w-full overflow-hidden [perspective:1200px]",
        className
      )}
      onClick={onFlip}
      type="button"
      {...props}
    >
      <span
        className={cn(
          "relative block h-full min-h-40 w-full overflow-hidden rounded-lg [transform-style:preserve-3d]"
        )}
      >
        <span
          aria-hidden={flipped}
          className={cn(
            "absolute inset-0 z-10 flex h-full w-full overflow-hidden rounded-lg border bg-background p-4 text-left text-sm ring-ring/30 transition duration-500 group-hover:border-primary group-focus-visible:ring-2 [backface-visibility:hidden] [transform:rotateY(0deg)] sm:p-5",
            flipped && "pointer-events-none z-0 opacity-0 [transform:rotateY(-180deg)]"
          )}
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
          }}
        >
          {front ?? (
            <span className="grid content-between gap-4">
              <span>
                <span className="block text-xs font-semibold uppercase text-muted-foreground">
                  Frente
                </span>
                <span className="mt-3 block font-medium">Clique para virar.</span>
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <RotateCw className="size-4" />
                Virar card
              </span>
            </span>
          )}
        </span>
        <span
          aria-hidden={!flipped}
          className={cn(
            "absolute inset-0 z-0 flex h-full w-full overflow-hidden rounded-lg border border-primary/60 bg-primary/10 p-4 text-left text-sm opacity-0 transition duration-500 [backface-visibility:hidden] [transform:rotateY(180deg)] sm:p-5",
            flipped && "z-10 opacity-100 [transform:rotateY(0deg)]"
          )}
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
          }}
        >
          {back ?? (
            <span className="grid content-between gap-4">
              <span>
                <span className="block text-xs font-semibold uppercase text-muted-foreground">
                  Verso
                </span>
                <span className="mt-3 block font-medium">Conteúdo revisado.</span>
              </span>
              <span className="text-muted-foreground">Clique novamente para revisar.</span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
