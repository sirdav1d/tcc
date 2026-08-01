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
            <h1 className="text-3xl font-semibold tracking-normal">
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
              <span className="rounded-md border bg-secondary px-3 py-1.5 text-sm">
                Modo demo
              </span>
            ) : null}
            <a
              className="inline-flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm"
              href={`/api/admin/exports/academic?format=json${exportQuery}`}
            >
              <Download className="size-4" />
              JSON
            </a>
            <a
              className="inline-flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm"
              href={`/api/admin/exports/academic?format=csv${exportQuery}`}
            >
              <Download className="size-4" />
              CSV
            </a>
          </div>
        </div>

        <form className="mb-6 flex flex-wrap items-end gap-3" method="get">
          <label className="grid gap-1 text-sm font-medium">
            De
            <input
              className="h-9 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
              defaultValue={range.from?.slice(0, 10)}
              name="from"
              type="date"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Até
            <input
              className="h-9 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
              defaultValue={range.to?.slice(0, 10)}
              name="to"
              type="date"
            />
          </label>
          <button
            className="inline-flex h-9 items-center rounded-md border bg-card px-3 text-sm"
            type="submit"
          >
            Aplicar período
          </button>
        </form>

        <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <article className="rounded-lg border bg-card p-4" key={metric.label}>
                <Icon className="mb-3 size-4 text-primary" />
                <p className="text-sm text-muted-foreground">{metric.label}</p>
                <p className="mt-1 text-2xl font-semibold">{metric.value}</p>
              </article>
            );
          })}
        </section>

        <AnalyticsCharts analytics={analytics} />

        <section className="mt-6 rounded-lg border bg-card p-5">
          <h2 className="mb-4 font-semibold">Gaps de competência</h2>
          <div className="grid gap-3 md:grid-cols-4">
            {analytics.gaps.map((gap) => (
              <div className="rounded-md border bg-background p-4" key={gap.label}>
                <p className="text-sm text-muted-foreground">{gap.label}</p>
                <div className="mt-3 h-2 rounded bg-muted">
                  <div
                    className="h-2 rounded bg-primary"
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
    <Link
      className="inline-flex h-9 items-center rounded-md border bg-card px-3 text-sm"
      href={href}
    >
      {label}
    </Link>
  );
}
