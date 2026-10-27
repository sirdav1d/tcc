import { CircleAlert, CircleCheck, Info, TrendingUp, type LucideIcon } from "lucide-react";
import { SellerPerformanceEmpty } from "@/components/admin/seller-performance-empty";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SELLER_SCORE_BAND_LABELS } from "@/constants/sellers";
import { sellerCompactDuration, sellerInitials, sellerLastTraining, sellerPercent, sellerScore } from "@/helpers/sellers";
import { cn } from "@/lib/utils";
import type { OverviewSeller } from "@/types/overview";
import type { SellerScore, SellerScoreBand } from "@/types/sellers";

const bandStyles: Record<SellerScoreBand, { icon: LucideIcon; iconTone: string; stroke: string }> = {
  consistent: { icon: CircleCheck, iconTone: "text-success", stroke: "stroke-success" },
  developing: { icon: TrendingUp, iconTone: "text-warning", stroke: "stroke-warning" },
  support: { icon: CircleAlert, iconTone: "text-destructive", stroke: "stroke-destructive" },
};
const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function SellerOverviewDetails({ seller }: { seller: OverviewSeller }) {
  const rating = sellerScore(seller);
  const metrics = [["Vitórias", sellerPercent(seller.winRate)], ["Mensagens", seller.averageMessages ?? "—"], ["Tempo", sellerCompactDuration(seller.averageActiveMs)], ["Treinos", seller.attempts]];
  return <>
    <DialogHeader className="flex-row items-center gap-4 pr-8">
      <Avatar className="size-14"><AvatarImage src={seller.avatar} alt="" /><AvatarFallback className="text-lg">{sellerInitials(seller.name)}</AvatarFallback></Avatar>
      <div className="flex min-w-0 flex-col gap-1.5"><DialogTitle className="truncate text-xl leading-tight font-semibold">{seller.name}</DialogTitle>{seller.attempts > 0 && <SellerBand rating={rating} />}</div>
    </DialogHeader>
    {seller.attempts === 0 ? <SellerPerformanceEmpty /> : <>
      <div className="flex items-center gap-8">
        {rating && <ScoreRing rating={rating} />}
        <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-5">{metrics.map(([label, value]) => <div className="flex flex-col gap-1" key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-heading text-xl font-semibold tabular-nums">{value}</dd></div>)}</dl>
      </div>
      <p className="text-xs text-muted-foreground">Último treino · {sellerLastTraining(seller.lastTrainingAt)}</p>
    </>}
  </>;
}

function SellerBand({ rating }: { rating: SellerScore | null }) {
  if (!rating) return <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Info aria-hidden="true" className="size-4" />Amostra pequena</span>;
  const { icon: Icon, iconTone } = bandStyles[rating.band];
  return <span className="flex items-center gap-1.5 text-sm"><Icon aria-hidden="true" className={cn("size-4", iconTone)} />{SELLER_SCORE_BAND_LABELS[rating.band]}</span>;
}

function ScoreRing({ rating }: { rating: SellerScore }) {
  return <div role="meter" aria-label="Score" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rating.score} aria-valuetext={`${rating.score} de 100, ${SELLER_SCORE_BAND_LABELS[rating.band]}`} className="relative grid size-24 shrink-0 place-items-center">
    <svg viewBox="0 0 80 80" aria-hidden="true" className="absolute inset-0 -rotate-90">
      <circle cx="40" cy="40" r={RING_RADIUS} fill="none" strokeWidth="6" className="stroke-muted" />
      <circle cx="40" cy="40" r={RING_RADIUS} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={RING_CIRCUMFERENCE} strokeDashoffset={RING_CIRCUMFERENCE * (1 - rating.score / 100)} className={bandStyles[rating.band].stroke} />
    </svg>
    <span aria-hidden="true" className="font-heading text-3xl font-semibold tabular-nums">{rating.score}</span>
  </div>;
}
