import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnalyticsPeriodFilter } from "@/components/admin/analytics-period-filter";
import type { AnalyticsDateRange } from "@/types/analytics";

export function OverviewFilters({ range }: { range: AnalyticsDateRange }) {
  return <div className="flex flex-wrap items-center gap-3">
    <AnalyticsPeriodFilter range={range} basePath="/dashboard" />
    <Button asChild variant="outline" size="sm"><a href={`/api/admin/exports/academic?format=csv&${range.query}`}><Download data-icon="inline-start" />Exportar CSV</a></Button>
  </div>;
}
