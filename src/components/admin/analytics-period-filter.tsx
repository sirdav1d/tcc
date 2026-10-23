import Link from "next/link";
import { CalendarDays, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OverviewDateField } from "@/components/admin/overview-date-field";
import { FieldGroup } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { analyticsPeriodLabel } from "@/helpers/analytics/period-label";
import type { AnalyticsDateRange } from "@/types/analytics";

export function AnalyticsPeriodFilter({ range, basePath }: { range: AnalyticsDateRange; basePath: string }) {
  return (
      <Popover>
        <PopoverTrigger asChild><Button variant="filter" size="sm" aria-label="Selecionar período dos indicadores"><CalendarDays data-icon="inline-start" />{analyticsPeriodLabel(range)}<ChevronDown data-icon="inline-end" /></Button></PopoverTrigger>
        <PopoverContent align="end" className="w-64 gap-4 p-4">
          <p className="font-medium">Período dos indicadores</p>
          <div className="flex flex-col gap-2">{["7d", "30d", "90d"].map((period) => <Button asChild size="sm" variant={range.period === period ? "outline-primary" : "outline"} key={period}><Link href={`${basePath}?period=${period}`} aria-current={range.period === period ? "true" : undefined}>Últimos {period.slice(0, -1)} dias</Link></Button>)}</div>
          <Separator />
          <form method="get" action={basePath} key={range.query}>
            <FieldGroup className="gap-3">
              <OverviewDateField name="from" label="De" defaultValue={range.fromDate} />
              <OverviewDateField name="to" label="Até" defaultValue={range.toDateInclusive} />
              <Button type="submit">Aplicar período</Button>
            </FieldGroup>
          </form>
        </PopoverContent>
      </Popover>
  );
}
