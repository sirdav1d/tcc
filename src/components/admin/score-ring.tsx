import { CircleAlert, CircleCheck, Info, TrendingUp, type LucideIcon } from "lucide-react";
import { SELLER_SCORE_BAND_LABELS, SELLER_SCORE_SMALL_SAMPLE_LABEL } from "@/constants/sellers";
import { cn } from "@/lib/utils";
import type { SellerScore, SellerScoreBand } from "@/types/sellers";

export const scoreBandStyles: Record<SellerScoreBand, { icon: LucideIcon; iconTone: string; stroke: string }> = {
  consistent: { icon: CircleCheck, iconTone: "text-success", stroke: "stroke-success" },
  developing: { icon: TrendingUp, iconTone: "text-warning", stroke: "stroke-warning" },
  support: { icon: CircleAlert, iconTone: "text-destructive", stroke: "stroke-destructive" },
};
const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function ScoreBand({ rating }: { rating: SellerScore | null }) {
  if (!rating) return <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Info aria-hidden="true" className="size-4" />{SELLER_SCORE_SMALL_SAMPLE_LABEL}</span>;
  const { icon: Icon, iconTone } = scoreBandStyles[rating.band];
  return <span className="flex items-center gap-1.5 text-sm"><Icon aria-hidden="true" className={cn("size-4", iconTone)} />{SELLER_SCORE_BAND_LABELS[rating.band]}</span>;
}

export function ScoreRing({ rating, label = "Score", className, valueClassName }: { rating: SellerScore; label?: string; className?: string; valueClassName?: string }) {
  return <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={rating.score} aria-valuetext={`${rating.score} de 100, ${SELLER_SCORE_BAND_LABELS[rating.band]}`} className={cn("relative grid size-24 shrink-0 place-items-center", className)}>
    <svg viewBox="0 0 80 80" aria-hidden="true" className="absolute inset-0 -rotate-90">
      <circle cx="40" cy="40" r={RING_RADIUS} fill="none" strokeWidth="6" className="stroke-muted" />
      <circle cx="40" cy="40" r={RING_RADIUS} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={RING_CIRCUMFERENCE} strokeDashoffset={RING_CIRCUMFERENCE * (1 - rating.score / 100)} className={scoreBandStyles[rating.band].stroke} />
    </svg>
    <span aria-hidden="true" className={cn("font-heading text-3xl font-semibold tabular-nums", valueClassName)}>{rating.score}</span>
  </div>;
}
