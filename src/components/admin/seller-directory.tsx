"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import sellersNotFound from "../../../public/illustrations/sellers-not-found.webp";
import { Plus, Search } from "lucide-react";
import { AnalyticsPeriodFilter } from "@/components/admin/analytics-period-filter";
import { CreateSellerButton } from "@/components/admin/create-seller-button";
import { OverviewHelp } from "@/components/admin/overview-help";
import { SellerDialogs } from "@/components/admin/seller-dialogs";
import { SellerPagination } from "@/components/admin/seller-pagination";
import { SellersTable } from "@/components/admin/sellers-table";
import { PageHeading } from "@/components/layout/page-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LEVELS } from "@/constants/levels";
import { SELLERS_MEMBER_LIMIT, SELLERS_PATH } from "@/constants/sellers";
import { sellerPage, sellerStage } from "@/helpers/sellers";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { Seller, SellerDialogState, SellerQuery, SellerSort } from "@/types/sellers";

export function SellerDirectory({ sellers: initialSellers, range }: { sellers: Seller[]; range: AnalyticsDateRange }) {
  const [sellers, setSellers] = useState(initialSellers);
  const [source, setSource] = useState(initialSellers);
  const [query, setQuery] = useState<SellerQuery>({ search: "", stage: "all", sort: "active", page: 1 });
  const [dialog, setDialog] = useState<SellerDialogState>(null);
  const [notice, setNotice] = useState("");
  const focusTarget = useRef<HTMLButtonElement | null>(null);
  if (source !== initialSellers) { setSource(initialSellers); setSellers(initialSellers); }
  const results = sellerPage(sellers, query);
  const availableSlots = Math.max(0, SELLERS_MEMBER_LIMIT - sellers.length);
  function open(state: NonNullable<SellerDialogState>, trigger: HTMLButtonElement | null) { focusTarget.current = trigger; setDialog(state); }
  function changeQuery(value: Partial<SellerQuery>) { setQuery((current) => ({ ...current, ...value, page: 1 })); }
  return <>
    <PageHeading title="Vendedores" titleAccessory={<OverviewHelp label="Sobre os vendedores">Cadastre sua equipe e acompanhe os resultados de treinamento no período selecionado.</OverviewHelp>} actions={sellers.length > 0 && <div className="flex flex-wrap items-center gap-3"><AnalyticsPeriodFilter range={range} basePath={SELLERS_PATH} />{availableSlots === 0 && <Button variant="outline" onClick={(event) => open({ type: "create" }, event.currentTarget)}>Retomar convite</Button>}<Button data-create-seller disabled={availableSlots === 0} onClick={(event) => open({ type: "create" }, event.currentTarget)}>Novo vendedor<Plus data-icon="inline-end" /></Button></div>} />
    {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
    {sellers.length === 0 ? <Card className="flex-1 gap-0 p-6"><Empty variant="conversation"><EmptyHeader><EmptyMedia><Image src="/illustrations/sellers-empty-clean.webp" width={256} height={192} className="h-auto w-48 object-contain sm:w-64" alt="" priority /></EmptyMedia><EmptyTitle><h2>Cadastre o primeiro vendedor</h2></EmptyTitle></EmptyHeader><EmptyContent className="mt-2"><CreateSellerButton onClick={(event) => open({ type: "create" }, event.currentTarget)} /></EmptyContent></Empty></Card> : <Card variant="overview" className="gap-4">
      <CardHeader><CardTitle className="sr-only">Vendedores da empresa</CardTitle><div className="flex flex-wrap items-center gap-3">
        <InputGroup controlSize="filter" className="w-full sm:max-w-90"><InputGroupInput aria-label="Buscar por nome" placeholder="Buscar por nome" value={query.search} onChange={(event) => changeQuery({ search: event.target.value })} /><InputGroupAddon><Search /></InputGroupAddon></InputGroup>
        <Select value={query.stage} onValueChange={(stage) => changeQuery({ stage })}><SelectTrigger variant="filter" aria-label="Filtrar por etapa" className="w-full sm:w-45"><SelectValue /></SelectTrigger><SelectContent><SelectGroup><SelectItem value="all">Todas as etapas</SelectItem>{Object.keys(LEVELS).map((level) => <SelectItem key={level} value={level}>N{level} · {sellerStage(Number(level))}</SelectItem>)}</SelectGroup></SelectContent></Select>
        <Select value={query.sort} onValueChange={(sort: SellerSort) => changeQuery({ sort })}><SelectTrigger variant="filter" aria-label="Ordenar vendedores" className="w-full sm:ml-auto sm:w-38"><SelectValue /></SelectTrigger><SelectContent><SelectGroup><SelectItem value="active">Mais ativos</SelectItem><SelectItem value="recent">Mais recentes</SelectItem><SelectItem value="name">Nome</SelectItem></SelectGroup></SelectContent></Select>
      </div></CardHeader>
      <CardContent>{results.total > 0 ? <SellersTable sellers={results.items} onAction={open} /> : <Empty variant="conversation" className="min-h-80 py-6">
        <EmptyHeader>
          <EmptyMedia><Image src={sellersNotFound} alt="" width={192} height={144} sizes="192px" loading="eager" /></EmptyMedia>
          <EmptyTitle><h2>Nenhum vendedor encontrado</h2></EmptyTitle>
          <EmptyDescription>Tente outro nome ou selecione outra etapa.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button variant="outline" onClick={() => setQuery({ search: "", stage: "all", sort: "active", page: 1 })}>Limpar filtros</Button></EmptyContent>
      </Empty>}</CardContent>
      {results.total > 0 && <CardFooter className="flex-wrap justify-between gap-4"><p aria-live="polite" className="text-xs text-muted-foreground">{results.start + 1}–{results.start + results.items.length} de {results.total} vendedores</p><SellerPagination page={results.page} lastPage={results.lastPage} onPageChange={(page) => setQuery((current) => ({ ...current, page }))} /></CardFooter>}
    </Card>}
    <SellerDialogs state={dialog} sellers={sellers} range={range} onChange={setDialog} onSellersChange={setSellers} onNotice={setNotice} focusTarget={focusTarget} />
  </>;
}
