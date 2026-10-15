import { Activity, Download, Gauge, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { PageHeading } from "@/components/layout/page-heading";
import { Badge } from "@/components/ui/badge";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnalyticsRangeError, parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import type { AnalyticsDateRange } from "@/types/analytics";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getAnalyticsForActor } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageActor("admin", "/dashboard");
  const params = await searchParams;
  const range = dashboardRange(params);
  if (!range) return <main className="mx-auto w-full max-w-7xl px-4 py-8"><p role="alert">Período inválido. Informe datas válidas em ordem cronológica.</p><Link href="/dashboard">Voltar aos filtros</Link></main>;
  const analytics = await getAnalyticsForActor(actor, range);
  const currentPeriod = typeof params.period === "string" ? params.period : !params.from && !params.to ? "7d" : undefined;
  const learningMetrics: Array<{ label: string; value: string | number; icon: LucideIcon }> = [
    { label: "SDRs ativos", value: analytics.activeSdrs, icon: Activity },
    { label: "Retenção de paciência", value: analytics.averagePatienceRetention === null ? "Sem amostra" : `${analytics.averagePatienceRetention}%`, icon: Gauge },
    { label: "Boss vencidos", value: analytics.bossWinRate === null ? "Sem tentativas" : `${analytics.bossWinRate}%`, icon: Trophy },
  ];

  return (
      <main className="mx-auto w-full max-w-7xl px-4 py-8">
        <div className="mb-6"><PageHeading eyebrow={actor.tenant.name} title="Learning analytics" description={`${range.label} de progresso e competências.`} actions={actor.demoMode ? <Badge variant="secondary">Modo demo</Badge> : undefined} /></div>
        <DashboardFilters range={range} currentPeriod={currentPeriod} />
        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          {learningMetrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <article className="rounded-lg border bg-card p-4" key={metric.label}>
                <Icon aria-hidden="true" className="mb-3 size-4 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{metric.label}</p>
                <p className="mt-1 font-heading text-2xl font-semibold">{metric.value}</p>
              </article>
            );
          })}
        </section>
        <p className="mb-3 text-sm text-muted-foreground">Progresso: estado atual da jornada. Paciência e vitórias: tentativas encerradas no período, no calendário de São Paulo.</p>
        <p className="mb-3 text-sm text-muted-foreground">Gaps: tentativas com violação explícita ou critério ausente na derrota, divididas pelas tentativas avaliadas em que o critério se aplica. Pendências durante a conversa não são falhas. Os percentuais podem se sobrepor.</p>
        {analytics.coverage && <p className="mb-4 text-sm text-muted-foreground">
          Base do período: {analytics.coverage.assessedV2Sessions} tentativas com avaliação v2; {analytics.coverage.legacySessions} tentativas legadas encerradas, sem inferência de gaps.
        </p>}
        <AnalyticsCharts analytics={analytics} />
      </main>
  );
}

function DashboardFilters({ range, currentPeriod }: { range: AnalyticsDateRange; currentPeriod?: string }) {
  const exportQuery = range.query ? `&${range.query}` : "";
  return (
    <section aria-label="Filtros de analytics" className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-5">
      <form className="flex min-w-0 flex-wrap items-end gap-2" method="get" key={range.query}>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          De
          <Input className="w-36 text-foreground" defaultValue={range.fromDate} name="from" type="date" />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Até
          <Input className="w-36 text-foreground" defaultValue={range.toDateInclusive} name="to" type="date" />
        </label>
        <Button type="submit" variant="outline">Aplicar período</Button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <div aria-label="Períodos rápidos" className="flex items-center gap-1" role="group">
          {["7d", "30d", "90d"].map((period) => (
            <Button asChild key={period} variant={currentPeriod === period ? "default" : "outline"}>
              <Link aria-current={currentPeriod === period ? "page" : undefined} href={`/dashboard?period=${period}`}>{period}</Link>
            </Button>
          ))}
        </div>
        <Button asChild variant="outline">
          <a href={`/api/admin/exports/academic?format=csv${exportQuery}`}><Download aria-hidden className="size-4" />CSV</a>
        </Button>
      </div>
    </section>
  );
}

function dashboardRange(params: Record<string, string | string[] | undefined>) {
  try { return parseAnalyticsDateRange(params); }
  catch (error) { if (error instanceof AnalyticsRangeError) return null; throw error; }
}
