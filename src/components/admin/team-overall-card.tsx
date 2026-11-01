import { OverviewHelp } from "@/components/admin/overview-help";
import {
  ScoreBand,
  ScoreRing,
  scoreBandStyles,
} from "@/components/admin/score-ring";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SELLER_SCORE_BAND_LABELS,
  SELLER_SCORE_MIN_ATTEMPTS,
  SELLER_SCORE_SMALL_SAMPLE_LABEL,
  SELLER_SCORE_WEIGHTS,
} from "@/constants/sellers";
import { cn } from "@/lib/utils";
import type { TeamScore, TeamScoreBand } from "@/types/sellers";
import { Info, type LucideIcon } from "lucide-react";
import Image from "next/image";
import waitingIllustration from "../../../public/illustrations/seller-performance-empty.webp";

const TITLE = "Overall da equipe";
const bandRows: Array<{
  band: TeamScoreBand;
  label: string;
  icon: LucideIcon;
  iconTone: string;
}> = [
  ...(["consistent", "developing", "support"] as const).map((band) => ({
    band,
    label: SELLER_SCORE_BAND_LABELS[band],
    ...scoreBandStyles[band],
  })),
  {
    band: "small-sample",
    label: SELLER_SCORE_SMALL_SAMPLE_LABEL,
    icon: Info,
    iconTone: "text-muted-foreground",
  },
];
const percent = (weight: number) => `${Math.round(weight * 100)}%`;
// The ring grows with the card, not the viewport: next to the weekly chart on xl screens the card is narrow.
const RING_SIZE = "size-32 @md/team-overall:size-44";

export function TeamOverallCard({ team }: { team: TeamScore }) {
  return (
    <Card variant="overview" role="region" aria-label={TITLE}>
      <TeamOverallHeader />
      <CardContent className="@container/team-overall flex min-h-53 items-center">
        {team.rating ? (
          <div className="flex w-full items-center gap-4">
            <div className="flex shrink-0 flex-col items-center gap-3">
              <ScoreRing
                rating={team.rating}
                label={TITLE}
                className={RING_SIZE}
                valueClassName="text-4xl @md/team-overall:text-5xl"
              />
              <ScoreBand rating={team.rating} />
            </div>
            <ul
              aria-label="Vendedores por faixa"
              className="ml-auto flex w-fit min-w-0 flex-col gap-3"
            >
              {bandRows.map(({ band, label, icon: Icon, iconTone }) => (
                <li
                  key={band}
                  className="flex items-center justify-between gap-6 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon
                      aria-hidden="true"
                      className={cn("size-4 shrink-0", iconTone)}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="tabular-nums">{team.bands[band]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Empty className="h-53">
            <EmptyHeader>
              <EmptyMedia className="mb-0">
                <Image
                  src={waitingIllustration}
                  alt=""
                  width={112}
                  height={112}
                  sizes="112px"
                />
              </EmptyMedia>
              <EmptyDescription>
               Os resultados aparecerão após as primeiras simulações da equipe.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
      {team.rating && (
        <CardFooter>
          <p className="text-xs text-muted-foreground">
            Baseado em {team.scoredSellers} de {team.totalSellers} vendedores no
            período
          </p>
        </CardFooter>
      )}
    </Card>
  );
}

export function TeamOverallSkeleton() {
  return (
    <Card variant="overview" role="region" aria-label={TITLE} aria-busy="true">
      <TeamOverallHeader />
      <CardContent className="@container/team-overall flex min-h-53 items-center gap-6">
        <span role="status" className="sr-only">
          Calculando o overall da equipe
        </span>
        <div className="flex shrink-0 flex-col items-center gap-3">
          <Skeleton className={cn(RING_SIZE, "rounded-full")} />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="ml-auto flex w-44 flex-col gap-3">
          {bandRows.map(({ band }) => (
            <Skeleton key={band} className="h-5 w-full" />
          ))}
        </div>
      </CardContent>
      <CardFooter>
        <Skeleton className="h-3 w-48" />
      </CardFooter>
    </Card>
  );
}

function TeamOverallHeader() {
  return (
    <CardHeader>
      <CardTitle>
        <h2>{TITLE}</h2>
      </CardTitle>
      <CardAction>
        <OverviewHelp label="Sobre o overall da equipe">
          Média do score dos vendedores com pelo menos{" "}
          {SELLER_SCORE_MIN_ATTEMPTS} treinos no período. O score combina
          vitórias ({percent(SELLER_SCORE_WEIGHTS.wins)}), mensagens até
          concluir ({percent(SELLER_SCORE_WEIGHTS.messages)}) e tempo ativo (
          {percent(SELLER_SCORE_WEIGHTS.time)}).
        </OverviewHelp>
      </CardAction>
    </CardHeader>
  );
}
