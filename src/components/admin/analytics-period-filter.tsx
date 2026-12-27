"use client";

import { useState, useTransition, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OverviewDateField } from "@/components/admin/overview-date-field";
import { BrandLoadingOverlay } from "@/components/brand/brand-loading-overlay";
import { FieldGroup } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { analyticsPeriodLabel } from "@/helpers/analytics/period-label";
import { useWholeLoader } from "@/hooks/use-loader-cycle";
import type { AnalyticsDateRange } from "@/types/analytics";

export function AnalyticsPeriodFilter({ range, basePath }: { range: AnalyticsDateRange; basePath: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const loading = useWholeLoader(pending);
  const navigate = (href: string) => { setOpen(false); startTransition(() => router.push(href)); };
  const choosePreset = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(event.currentTarget.getAttribute("href")!);
  };
  const applyRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) if (typeof value === "string") params.append(name, value);
    navigate(`${basePath}?${params}`);
  };
  return (<>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild><Button variant="filter" size="sm" aria-label="Selecionar período dos indicadores"><CalendarDays data-icon="inline-start" />{analyticsPeriodLabel(range)}<ChevronDown data-icon="inline-end" /></Button></PopoverTrigger>
        <PopoverContent align="end" className="w-64 gap-4 p-4">
          <p className="font-medium">Período dos indicadores</p>
          <div className="flex flex-col gap-2">{["7d", "30d", "90d"].map((period) => <Button asChild size="sm" variant={range.period === period ? "outline-primary" : "outline"} key={period}><Link href={`${basePath}?period=${period}`} onClick={choosePreset} aria-current={range.period === period ? "true" : undefined}>Últimos {period.slice(0, -1)} dias</Link></Button>)}</div>
          <Separator />
          <form method="get" action={basePath} key={range.query} onSubmit={applyRange}>
            <FieldGroup className="gap-3">
              <OverviewDateField name="from" label="De" defaultValue={range.fromDate} />
              <OverviewDateField name="to" label="Até" defaultValue={range.toDateInclusive} />
              <Button type="submit">Aplicar período</Button>
            </FieldGroup>
          </form>
        </PopoverContent>
      </Popover>
      {loading && <BrandLoadingOverlay label="Atualizando indicadores" />}
  </>);
}
