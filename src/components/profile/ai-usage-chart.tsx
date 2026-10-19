"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import {
  formatAiUsageChartDate,
  formatAiUsageCompactNumber,
  formatAiUsageNumber,
} from "@/helpers/ai/usage-presentation";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

const chartConfig = {
  tokens: { label: "Tokens", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function AiUsageChart({ data }: { data: PersonalAiUsageReport["daily"] }) {
  const gradientId = `ai-usage-${useId().replace(/:/g, "")}`;
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-56 min-h-56 w-full [&_.recharts-surface]:focus-visible:outline-2 [&_.recharts-surface]:focus-visible:outline-ring">
      <AreaChart accessibilityLayer aria-label="Tokens utilizados por dia" data={data} margin={{ left: 4, right: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} tickFormatter={formatAiUsageChartDate} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={54} tickFormatter={formatAiUsageCompactNumber} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent valueFormatter={(value) => typeof value === "number" ? formatAiUsageNumber(value) : String(value)} />} />
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-tokens)" stopOpacity={0.3} />
            <stop offset="100%" stopColor="var(--color-tokens)" stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <Area dataKey="tokens" type="monotone" fill={`url(#${gradientId})`} stroke="var(--color-tokens)" strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}
