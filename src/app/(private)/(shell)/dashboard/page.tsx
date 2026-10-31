import Link from "next/link";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { OverviewEmpty } from "@/components/admin/overview-empty";
import { OverviewFilters } from "@/components/admin/overview-filters";
import { OverviewHelp } from "@/components/admin/overview-help";
import { OverviewMetrics } from "@/components/admin/overview-metrics";
import { OverviewSellers } from "@/components/admin/overview-sellers";
import { PageHeading } from "@/components/layout/page-heading";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AnalyticsRangeError, parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { teamScore } from "@/helpers/sellers";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getOverviewForActor } from "@/lib/supabase/overview-store";
import { getManagerSetupForActor } from "@/lib/supabase/manager-setup-store";
import { getAnalyticsForActor } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visão geral" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("admin", "/dashboard");
  const range = dashboardRange(await searchParams);
  if (!range) return <main className="p-6"><Alert variant="destructive"><AlertTitle>Período inválido</AlertTitle><AlertDescription>Informe datas válidas em ordem cronológica. <Link href="/dashboard" className="underline">Voltar aos filtros</Link></AlertDescription></Alert></main>;
  const setup = await getManagerSetupForActor(actor);
  const data = setup.sellersRegistered ? await Promise.all([getAnalyticsForActor(actor, range), getOverviewForActor(actor, range)]).then(([analytics, overview]) => ({ analytics, overview })) : null;
  const needsSetup = !data || (!setup.contextConfigured && data.overview.evaluatedAttempts === 0 && data.analytics.activeSdrs === 0);
  return (
    <main className="private-page">
      <PageHeading title="Visão geral" titleAccessory={<><OverviewHelp>Os resultados da equipe aparecem após os primeiros treinos.</OverviewHelp>{actor.demoMode && <Badge variant="secondary">Modo demo</Badge>}</>} actions={!needsSetup && <OverviewFilters range={range} />} />
      {needsSetup ? <OverviewEmpty contextConfigured={setup.contextConfigured} range={range} /> : data && <>
        <OverviewMetrics overview={data.overview} activeSdrs={actor.demoMode ? data.overview.sellers.filter((seller) => seller.attempts > 0).length : data.analytics.activeSdrs} />
        <AnalyticsCharts weeks={data.overview.weeklyTraining} team={teamScore(data.overview.sellers)} />
        <OverviewSellers key={range.query} sellers={data.overview.sellers} />
      </>}
    </main>
  );
}

function dashboardRange(params: Record<string, string | string[] | undefined>) {
  try { return parseAnalyticsDateRange(params); }
  catch (error) { if (error instanceof AnalyticsRangeError) return null; throw error; }
}
