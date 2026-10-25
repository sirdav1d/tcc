"use client";

import { RotateCw } from "lucide-react";
import { useId } from "react";
import Image from "next/image";
import FlipCard from "@/components/FlipCard";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { LEVEL_ZERO_CARD_LABELS } from "@/constants/level-zero";
import type { LearningCard } from "@/types/level-zero";

export function LearningCards({ cards, flipped, onFlip }: {
  cards: LearningCard[];
  flipped: Record<string, boolean>;
  onFlip: (id: string) => void;
}) {
  const id = useId();
  return <div className="grid flex-1 auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-4">
    {cards.map((card) => {
      const descriptionId = `${id}-${card.id}`;
      return <FlipCard key={card.id} ariaLabel={card.title} ariaDescribedBy={`${descriptionId}-${flipped[card.id] ? "back" : "front"}`} flipped={Boolean(flipped[card.id])} onFlipChange={() => onFlip(card.id)}
        width="100%" height="auto" radius={16} className="min-h-80" background="var(--background)" color="var(--card-foreground)" shadow={false} glare={false} tilt={false} hoverScale={1} draggable={false}
        front={<LearningCardFace card={card} descriptionId={`${descriptionId}-front`} text={card.prompt.replace(/^[^:]+:\s*/, "")} flipped={Boolean(flipped[card.id])} />}
        back={<LearningCardFace card={card} descriptionId={`${descriptionId}-back`} text={card.answer} flipped={Boolean(flipped[card.id])} />} />;
    })}
  </div>;
}

function LearningCardFace({ card, descriptionId, text, flipped }: { card: LearningCard; descriptionId: string; text: string; flipped: boolean }) {
  const label = LEVEL_ZERO_CARD_LABELS[card.id];
  return <Card variant="learning-card" className="min-h-80" data-flipped={flipped}>
    <CardHeader className="grid-cols-[auto_minmax(0,1fr)] items-center has-data-[slot=card-description]:grid-rows-1">
      <span data-slot="learning-letter" aria-hidden="true">{label.letter}</span>
      <div className="flex flex-col gap-1"><CardTitle><h3>{label.title}</h3></CardTitle>{label.subtitle && <CardDescription>{label.subtitle}</CardDescription>}</div>
    </CardHeader>
    <CardContent className="flex flex-1 flex-col gap-3">
      <CardDescription id={descriptionId}>{text}</CardDescription>
      {label.illustration && <Image className="mx-auto mt-auto h-[clamp(160px,24svh,240px)] w-full shrink-0 object-contain" src={label.illustration} alt="" aria-hidden="true" width={512} height={512} sizes="240px" />}
    </CardContent>
    <CardFooter className="gap-2"><RotateCw aria-hidden="true" />Clique para virar</CardFooter>
  </Card>;
}
