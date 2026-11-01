import { TeamOverallSkeleton } from "@/components/admin/team-overall-card";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const METRIC_SKELETONS = 4;

// Mirrors the overview layout on its first load; period changes keep the filter's overlay over the current data.
export default function DashboardLoading() {
  return <main className="private-page" aria-busy="true">
    <span role="status" className="sr-only">Carregando a visão geral</span>
    <header className="flex min-h-11 items-center"><Skeleton className="h-9 w-48" /></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: METRIC_SKELETONS }, (_, index) => <Card variant="metric" key={index}>
      <CardHeader><Skeleton className="h-4 w-28" /></CardHeader>
      <CardContent className="flex flex-col gap-2"><Skeleton className="h-9 w-16" /><Skeleton className="h-3 w-36" /></CardContent>
    </Card>)}</section>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.73fr)_minmax(0,1fr)]">
      <Card variant="overview"><CardHeader><Skeleton className="h-5 w-40" /></CardHeader><CardContent><Skeleton className="h-53 w-full" /></CardContent></Card>
      <TeamOverallSkeleton />
    </div>
    <Card variant="overview"><CardHeader><Skeleton className="h-5 w-56" /></CardHeader><CardContent className="flex flex-col gap-3">{Array.from({ length: METRIC_SKELETONS }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}</CardContent></Card>
  </main>;
}
