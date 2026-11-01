"use client";

import { TeamOverallCard } from "@/components/admin/team-overall-card";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia
} from "@/components/ui/empty";
import type { OverviewWeek } from "@/types/overview";
import type { TeamScore } from "@/types/sellers";
import Image from "next/image";
import { Bar, BarChart, LabelList, XAxis } from "recharts";
import waitingIllustration from "../../../public/illustrations/seller-performance-empty.webp";

const trainingConfig = {
  wins: { label: "Vitórias", color: "var(--primary)" },
  losses: { label: "Derrotas", color: "var(--muted-foreground)" },
} satisfies ChartConfig;

export function AnalyticsCharts({
  weeks,
  team,
}: {
  weeks: OverviewWeek[];
  team: TeamScore;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.73fr)_minmax(0,1fr)]">
      <WeeklyTraining weeks={weeks} />
      <TeamOverallCard team={team} />
    </div>
  );
}

function WeeklyTraining({ weeks }: { weeks: OverviewWeek[] }) {
  const hasData = weeks.some((week) => week.wins + week.losses > 0);
  return (
    <Card variant="overview" role="region" aria-label="Treinos por semana">
      <CardHeader>
        <CardTitle>
          <h2>Treinos por semana</h2>
        </CardTitle>
        <CardAction>
          <div className="flex gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" />
              Vitórias
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-muted-foreground" />
              Derrotas
            </span>
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ChartContainer
            config={trainingConfig}
            className="h-53 w-full"
            aria-label="Vitórias e derrotas por semana"
          >
            <BarChart
              accessibilityLayer
              aria-label="Vitórias e derrotas por semana"
              data={weeks}
              margin={{ top: 28, left: 8, right: 8 }}
              barGap={8}
            >
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={12}
                minTickGap={8}
                tick={{ fontSize: 11 }}
              />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <Bar
                dataKey="wins"
                fill="var(--color-wins)"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="wins"
                  position="top"
                  offset={8}
                  className="fill-foreground text-xs"
                />
              </Bar>
              <Bar
                dataKey="losses"
                fill="var(--color-losses)"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="losses"
                  position="top"
                  offset={8}
                  className="fill-foreground text-xs"
                />
              </Bar>
            </BarChart>
          </ChartContainer>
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
        {hasData && (
          <table className="sr-only">
            <caption>Resultados semanais dos treinos</caption>
            <thead>
              <tr>
                <th scope="col">Semana</th>
                <th scope="col">Vitórias</th>
                <th scope="col">Derrotas</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.label}>
                  <th scope="row">{week.label}</th>
                  <td>{week.wins}</td>
                  <td>{week.losses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
