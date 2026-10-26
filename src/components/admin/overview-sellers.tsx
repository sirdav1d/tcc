"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OVERVIEW_SELLERS_PAGE_SIZE } from "@/constants/overview";
import { SellerPagination } from "@/components/admin/seller-pagination";
import { SellerPerformanceEmpty } from "@/components/admin/seller-performance-empty";
import { sellerInitials as initials, sellerLastTraining as lastTraining, sellerDuration as duration, sellerPercent as percent, sellerStage as stage } from "@/helpers/sellers";
import type { OverviewSeller } from "@/types/overview";

const ordering = {
  active: { label: "Mais ativos", compare: (a: OverviewSeller, b: OverviewSeller) => b.attempts - a.attempts },
  recent: { label: "Mais recentes", compare: (a: OverviewSeller, b: OverviewSeller) => (b.lastTrainingAt ?? "").localeCompare(a.lastTrainingAt ?? "") },
  name: { label: "Nome", compare: (a: OverviewSeller, b: OverviewSeller) => a.name.localeCompare(b.name, "pt-BR") },
};

export function OverviewSellers({ sellers }: { sellers: OverviewSeller[] }) {
  const [sort, setSort] = useState<keyof typeof ordering>("active");
  const [page, setPage] = useState(1);
  const ordered = sellers.toSorted(ordering[sort].compare);
  const lastPage = Math.max(1, Math.ceil(sellers.length / OVERVIEW_SELLERS_PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const start = (currentPage - 1) * OVERVIEW_SELLERS_PAGE_SIZE;
  const visible = ordered.slice(start, start + OVERVIEW_SELLERS_PAGE_SIZE);
  return (
    <Card variant="overview" id="vendedores" className="scroll-mt-6" role="region" aria-label="Desempenho dos vendedores">
      <CardHeader className="items-center"><CardTitle><h2>Desempenho dos vendedores</h2></CardTitle><CardAction>
        <Select value={sort} onValueChange={(value: keyof typeof ordering) => { setSort(value); setPage(1); }}><SelectTrigger aria-label="Ordenar vendedores" size="xs"><SelectValue /></SelectTrigger><SelectContent><SelectGroup>{Object.entries(ordering).map(([value, option]) => <SelectItem value={value} key={value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent></Select>
      </CardAction></CardHeader>
      <CardContent>
        {sellers.length ? <Table>
          <TableHeader><TableRow className="bg-muted hover:bg-muted"><TableHead className="w-[32%] rounded-l-sm">Vendedor</TableHead><TableHead>Etapa atual</TableHead><TableHead className="text-center">Treinos</TableHead><TableHead className="text-center">Mensagens</TableHead><TableHead className="text-center">Vitórias</TableHead><TableHead>Último treino</TableHead><TableHead className="rounded-r-sm"><span className="sr-only">Detalhes</span></TableHead></TableRow></TableHeader>
          <TableBody>{visible.map((seller) => <SellerRow seller={seller} key={seller.id} />)}</TableBody>
        </Table> : <Empty className="min-h-60"><EmptyHeader><EmptyTitle>A equipe aparecerá aqui</EmptyTitle><EmptyDescription>Quando houver vendedores na empresa, você poderá acompanhar seu desempenho.</EmptyDescription></EmptyHeader></Empty>}
      </CardContent>
      {sellers.length > 0 && <CardFooter className="flex-wrap justify-between gap-4">
        <p aria-live="polite" className="text-xs text-muted-foreground">{start + 1}–{Math.min(start + OVERVIEW_SELLERS_PAGE_SIZE, sellers.length)} de {sellers.length} vendedores</p>
        <SellerPagination page={currentPage} lastPage={lastPage} onPageChange={setPage} />
      </CardFooter>}
    </Card>
  );
}

function SellerRow({ seller }: { seller: OverviewSeller }) {
  return <TableRow>
    <TableCell><div className="flex items-center gap-3"><Avatar size="lg"><AvatarImage src={seller.avatar} alt="" /><AvatarFallback>{initials(seller.name)}</AvatarFallback></Avatar><span className="whitespace-nowrap">{seller.name}</span></div></TableCell>
    <TableCell><div className="flex items-center gap-3 whitespace-nowrap"><Badge variant="secondary">N{seller.currentLevel}</Badge><span className="text-muted-foreground">{stage(seller.currentLevel)}</span></div></TableCell>
    <TableCell className="text-center tabular-nums">{seller.attempts}</TableCell>
    <TableCell className="text-center tabular-nums">{seller.averageMessages ?? "—"}</TableCell>
    <TableCell className="text-center tabular-nums">{percent(seller.winRate)}</TableCell>
    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{lastTraining(seller.lastTrainingAt)}</TableCell>
    <TableCell><Dialog><DialogTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Ver desempenho de ${seller.name}`}><ChevronRight /></Button></DialogTrigger><DialogContent>
      <DialogHeader><DialogTitle>{seller.name}</DialogTitle><DialogDescription>Nível {seller.currentLevel} · {stage(seller.currentLevel)}. Resultados no período selecionado.</DialogDescription></DialogHeader>
      {seller.attempts === 0 ? <SellerPerformanceEmpty /> : <dl className="grid grid-cols-2 gap-6"><div><dt className="text-sm text-muted-foreground">Treinos avaliados</dt><dd className="font-heading text-2xl font-semibold">{seller.attempts}</dd></div><div><dt className="text-sm text-muted-foreground">Mensagens até concluir</dt><dd className="font-heading text-2xl font-semibold">{seller.averageMessages ?? "—"}</dd></div><div><dt className="text-sm text-muted-foreground">Tempo até concluir</dt><dd className="font-heading text-2xl font-semibold">{duration(seller.averageActiveMs)}</dd></div><div><dt className="text-sm text-muted-foreground">Vitórias</dt><dd className="font-heading text-2xl font-semibold">{percent(seller.winRate)}</dd></div><div><dt className="text-sm text-muted-foreground">Último treino</dt><dd>{lastTraining(seller.lastTrainingAt)}</dd></div></dl>}
    </DialogContent></Dialog></TableCell>
  </TableRow>;
}

