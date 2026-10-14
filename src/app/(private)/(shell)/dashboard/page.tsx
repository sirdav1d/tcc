import {
  Activity,
  Bot,
  Download,
  Gauge,
  Timer,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getAnalyticsForActor } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageActor("admin", "/dashboard");
  const range = parseAnalyticsDateRange(await searchParams);
  const analytics = await getAnalyticsForActor(actor, range);
  const exportQuery = range.query ? `&${range.query}` : "";

  const metrics: Array<{
    label: string;
    value: string | number;
    icon: LucideIcon;
  }> = [
    { label: "SDRs ativos", value: analytics.activeSdrs, icon: Activity },
    {
      label: "Retenção de paciência",
      value: `${analytics.averagePatienceRetention}%`,
      icon: Gauge,
    },
    { label: "Boss vencidos", value: `${analytics.bossWinRate}%`, icon: Trophy },
    { label: "Tokens de IA", value: analytics.aiTokensUsed, icon: Bot },
    {
      label: "Custo por sessão",
      value: formatUsd(analytics.averageCostPerSession),
      icon: Bot,
    },
    { label: "TTFB p95", value: `${analytics.ttfbP95Ms} ms`, icon: Timer },
  ];

  return (
      <main className="mx-auto w-full max-w-7xl px-4 py-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{actor.tenant.name}</p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
              Learning analytics
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {range.label} de progresso, gaps e custo por sessão.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PeriodLink href="/dashboard?period=7d" label="7d" />
            <PeriodLink href="/dashboard?period=30d" label="30d" />
            <PeriodLink href="/dashboard?period=90d" label="90d" />
            {actor.demoMode ? (
              <Badge variant="secondary">
                Modo demo
              </Badge>
            ) : null}
            <Button asChild size="sm" variant="outline"><a
              href={`/api/admin/exports/academic?format=json${exportQuery}`}
            >
              <Download data-icon="inline-start" />
              JSON
            </a></Button>
            <Button asChild size="sm" variant="outline"><a
              href={`/api/admin/exports/academic?format=csv${exportQuery}`}
            >
              <Download data-icon="inline-start" />
              CSV
            </a></Button>
          </div>
        </div>

        <form className="mb-6 flex flex-wrap items-end gap-3" method="get">
          <label className="grid gap-1 text-sm font-medium">
            De
            <Input
              defaultValue={range.from?.slice(0, 10)}
              name="from"
              type="date"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Até
            <Input
              defaultValue={range.to?.slice(0, 10)}
              name="to"
              type="date"
            />
          </label>
          <Button
            variant="outline"
            type="submit"
          >
            Aplicar período
          </Button>
        </form>

        <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <article className="rounded-lg border bg-card p-4" key={metric.label}>
                <Icon aria-hidden="true" className="mb-3 size-4 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{metric.label}</p>
                <p className="mt-1 text-2xl font-semibold">{metric.value}</p>
              </article>
            );
          })}
        </section>

        <AnalyticsCharts analytics={analytics} />

        <section className="mt-6 rounded-lg border bg-card p-5">
          <h2 className="mb-4 font-semibold">Gaps de competência</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {analytics.gaps.map((gap) => (
              <div className="rounded-md border bg-background p-4" key={gap.label}>
                <p className="text-sm text-muted-foreground">{gap.label}</p>
                <div className="mt-3 h-2 rounded bg-muted">
                  <div
                    className="h-2 rounded bg-foreground"
                    style={{ width: `${gap.value}%` }}
                  />
                </div>
                <p className="mt-2 text-sm font-medium">{gap.value}% dos eventos</p>
              </div>
            ))}
          </div>
        </section>
      </main>
  );
}

function formatUsd(value: number) {
  if (value <= 0) {
    return "US$ 0";
  }

  return `US$ ${value.toFixed(value < 0.01 ? 4 : 2)}`;
}

function PeriodLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild size="sm" variant="outline"><Link
      href={href}
    >
      {label}
    </Link></Button>
  );
}
