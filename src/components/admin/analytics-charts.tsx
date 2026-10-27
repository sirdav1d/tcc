"use client";

import { Bar, BarChart, LabelList, XAxis } from "recharts";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { OverviewHelp } from "@/components/admin/overview-help";
import { sellerStage } from "@/helpers/sellers";
import type { OverviewSnapshot, OverviewWeek } from "@/types/overview";

const trainingConfig = { wins: { label: "Vitórias", color: "var(--primary)" }, losses: { label: "Derrotas", color: "var(--muted-foreground)" } } satisfies ChartConfig;

export function AnalyticsCharts({ weeks, journey }: { weeks: OverviewWeek[]; journey: OverviewSnapshot["journeyProgress"] }) {
  return <div className="grid gap-4 xl:grid-cols-[minmax(0,1.73fr)_minmax(0,1fr)]"><WeeklyTraining weeks={weeks} /><JourneyProgress journey={journey} /></div>;
}

function WeeklyTraining({ weeks }: { weeks: OverviewWeek[] }) {
  const hasData = weeks.some((week) => week.wins + week.losses > 0);
  return <Card variant="overview" role="region" aria-label="Treinos por semana">
    <CardHeader><CardTitle><h2>Treinos por semana</h2></CardTitle><CardAction><div className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" />Vitórias</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted-foreground" />Derrotas</span></div></CardAction></CardHeader>
    <CardContent>
      {hasData ? <ChartContainer config={trainingConfig} className="h-53 w-full" aria-label="Vitórias e derrotas por semana">
        <BarChart accessibilityLayer aria-label="Vitórias e derrotas por semana" data={weeks} margin={{ top: 28, left: 8, right: 8 }} barGap={8}>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={12} minTickGap={8} tick={{ fontSize: 11 }} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
          <Bar dataKey="wins" fill="var(--color-wins)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false}><LabelList dataKey="wins" position="top" offset={8} className="fill-foreground text-xs" /></Bar>
          <Bar dataKey="losses" fill="var(--color-losses)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false}><LabelList dataKey="losses" position="top" offset={8} className="fill-foreground text-xs" /></Bar>
        </BarChart>
      </ChartContainer> : <Empty className="h-53"><EmptyHeader><EmptyTitle>Nenhum treino neste período</EmptyTitle><EmptyDescription>Os resultados aparecerão após as primeiras simulações da equipe.</EmptyDescription></EmptyHeader></Empty>}
      {hasData && <table className="sr-only"><caption>Resultados semanais dos treinos</caption><thead><tr><th scope="col">Semana</th><th scope="col">Vitórias</th><th scope="col">Derrotas</th></tr></thead><tbody>{weeks.map((week) => <tr key={week.label}><th scope="row">{week.label}</th><td>{week.wins}</td><td>{week.losses}</td></tr>)}</tbody></table>}
    </CardContent>
  </Card>;
}

function JourneyProgress({ journey }: { journey: OverviewSnapshot["journeyProgress"] }) {
  const total = journey.reduce((sum, level) => sum + level.sellers, 0);
  return <Card variant="overview" role="region" aria-label="Progresso na jornada">
    <CardHeader><CardTitle><h2>Progresso na jornada</h2></CardTitle><CardAction><OverviewHelp label="Sobre o progresso na jornada">Quantidade de vendedores em cada nível.</OverviewHelp></CardAction></CardHeader>
    <CardContent className="flex min-h-53 flex-col justify-between gap-3">
      {journey.filter(({ level }) => level > 0).map(({ level, sellers }) => <div className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_1.5rem] items-center gap-3 text-sm" key={level}><span className="truncate">{sellerStage(level)}</span><Progress tone="primary" value={total ? sellers * 100 / total : 0} aria-label={sellerStage(level)} aria-valuetext={`${sellers} de ${total} vendedores`} className="h-1.5" /><span className="text-right tabular-nums">{sellers}</span></div>)}
    </CardContent>
    <CardFooter><p className="text-xs text-muted-foreground">{total} {total === 1 ? "vendedor cadastrado" : "vendedores cadastrados"}</p></CardFooter>
  </Card>;
}
