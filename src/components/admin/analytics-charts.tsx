"use client";

import { useId, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { AnalyticsSnapshot } from "@/types/domain";

const progressConfig = {
  completed: { label: "Concluído", color: "var(--chart-1)" },
  inProgress: { label: "Em progresso", color: "var(--chart-2)" },
} satisfies ChartConfig;
const patienceConfig = { average: { label: "Paciência média", color: "var(--chart-3)" } } satisfies ChartConfig;
const gapsConfig = { value: { label: "Tentativas com falha", color: "var(--chart-1)" } } satisfies ChartConfig;
const formatPercent = (value: unknown) => value === null ? "Sem amostra" : `${value}%`;

export function AnalyticsCharts({ analytics }: { analytics: AnalyticsSnapshot }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ProgressChart data={analytics.progressByLevel} />
      <PatienceChart data={analytics.patienceTrend} />
      <GapsChart data={analytics.gaps} />
    </div>
  );
}

function ProgressChart({ data }: { data: AnalyticsSnapshot["progressByLevel"] }) {
  const title = "Progresso atual por nível";
  return (
    <ChartPanel title={title} config={progressConfig} empty={!data.length}>
      <BarChart accessibilityLayer aria-label={title} data={data} margin={{ left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="level" tickLine={false} axisLine={false} tickMargin={10} />
        <YAxis allowDecimals={false} domain={[0, (maximum: number) => Math.max(1, maximum)]} tickLine={false} axisLine={false} width={48} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="completed" fill="var(--color-completed)" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        <Bar dataKey="inProgress" fill="var(--color-inProgress)" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
      </BarChart>
    </ChartPanel>
  );
}

function PatienceChart({ data }: { data: AnalyticsSnapshot["patienceTrend"] }) {
  const gradientId = `patience-${useId().replace(/:/g, "")}`;
  const title = "Retenção de paciência";
  return (
    <ChartPanel title={title} config={patienceConfig} empty={!data.length}
      table={<AnalyticsDataTable caption={title} headers={["Data", "Média", "Amostras"]} rows={data.map((row) => [row.day, formatPercent(row.average), row.samples ?? "—"])} />} >
      <AreaChart accessibilityLayer aria-label={title} data={data} margin={{ left: 0, right: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} minTickGap={20} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} tickFormatter={formatPercent} width={48} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent valueFormatter={formatPercent} />} />
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-average)" stopOpacity={0.3} />
            <stop offset="100%" stopColor="var(--color-average)" stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <Area connectNulls={false} dataKey="average" type="monotone" fill={`url(#${gradientId})`} stroke="var(--color-average)" strokeWidth={2} dot={data.length === 1} isAnimationActive={false} />
      </AreaChart>
    </ChartPanel>
  );
}

function GapsChart({ data }: { data: AnalyticsSnapshot["gaps"] }) {
  const title = "Gaps de competência";
  return (
    <ChartPanel title={title} config={gapsConfig} empty={!data.length} className="lg:col-span-2"
      table={<AnalyticsDataTable caption={title} headers={["Critério", "Incidência", "Tentativas com erro / avaliadas"]} rows={data.map((row) => [row.label, formatPercent(row.value), row.denominator === undefined ? "—" : `${row.numerator} / ${row.denominator}`])} />} >
      <BarChart accessibilityLayer aria-label={title} data={data} layout="vertical" margin={{ left: 0, right: 40 }}>
        <CartesianGrid horizontal={false} />
        <YAxis dataKey="label" type="category" tickLine={false} axisLine={false} width={160} tickMargin={8} />
        <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} tickFormatter={formatPercent} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent valueFormatter={formatPercent} />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false}>
          <LabelList dataKey="value" position="right" offset={8} formatter={formatPercent} className="fill-foreground text-xs" />
        </Bar>
      </BarChart>
    </ChartPanel>
  );
}

function ChartPanel({ title, config, empty, className, children, table }: {
  title: string; config: ChartConfig; empty: boolean; className?: string; children: ReactNode; table?: ReactNode;
}) {
  return (
    <Card aria-label={title} role="region" className={className}>
      <CardHeader><CardTitle><h2>{title}</h2></CardTitle></CardHeader>
      <CardContent>
        {empty ? <p role="status" className="flex h-64 items-center justify-center text-sm text-muted-foreground">Sem dados neste período.</p> : (
          <ChartContainer config={config} className="aspect-auto h-64 min-h-64 w-full [&_.recharts-surface]:focus-visible:outline-2 [&_.recharts-surface]:focus-visible:outline-ring">
            {children}
          </ChartContainer>
        )}
        {!empty && table}
      </CardContent>
    </Card>
  );
}

function AnalyticsDataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: Array<Array<string | number>> }) {
  return <div className="mt-4 max-h-56 overflow-auto rounded border">
    <table className="w-full text-left text-xs">
      <caption className="p-2 text-left font-medium">{caption}: valores</caption>
      <thead><tr>{headers.map((header) => <th className="p-2" scope="col" key={header}>{header}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>{row.map((value, cell) => <td className="border-t p-2" key={cell}>{value}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}
