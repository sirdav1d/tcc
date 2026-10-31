import { ScoreBand, ScoreRing } from "@/components/admin/score-ring";
import { SellerPerformanceEmpty } from "@/components/admin/seller-performance-empty";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sellerCompactDuration, sellerInitials, sellerLastTraining, sellerPercent, sellerScore } from "@/helpers/sellers";
import type { OverviewSeller } from "@/types/overview";

export function SellerOverviewDetails({ seller }: { seller: OverviewSeller }) {
  const rating = sellerScore(seller);
  const metrics = [["Vitórias", sellerPercent(seller.winRate)], ["Mensagens", seller.averageMessages ?? "—"], ["Tempo", sellerCompactDuration(seller.averageActiveMs)], ["Treinos", seller.attempts]];
  return <>
    <DialogHeader className="flex-row items-center gap-4 pr-8">
      <Avatar className="size-14"><AvatarImage src={seller.avatar} alt="" /><AvatarFallback className="text-lg">{sellerInitials(seller.name)}</AvatarFallback></Avatar>
      <div className="flex min-w-0 flex-col gap-1.5"><DialogTitle className="truncate text-xl leading-tight font-semibold">{seller.name}</DialogTitle>{seller.attempts > 0 && <ScoreBand rating={rating} />}</div>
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
