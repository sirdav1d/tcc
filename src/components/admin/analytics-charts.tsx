"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsSnapshot } from "@/types/domain";

export function AnalyticsCharts({ analytics }: { analytics: AnalyticsSnapshot }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-lg border bg-card p-5">
        <h2 className="mb-4 font-semibold">Progresso por nível</h2>
        <div className="h-72">
          <ResponsiveContainer height="100%" width="100%">
            <BarChart data={analytics.progressByLevel}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="level" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="completed" fill="var(--color-chart-1)" name="Concluído" />
              <Bar dataKey="inProgress" fill="var(--color-chart-2)" name="Em progresso" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-lg border bg-card p-5">
        <h2 className="mb-4 font-semibold">Retenção de paciência</h2>
        <div className="h-72">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart data={analytics.patienceTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Line
                dataKey="average"
                name="Média"
                stroke="var(--color-chart-3)"
                strokeWidth={3}
                type="monotone"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
