"use client";

import { useRef } from "react";
import { MoreHorizontal, Pencil, Trash2, UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sellerInitials, sellerLastTraining, sellerPercent, sellerStage } from "@/helpers/sellers";
import type { Seller, SellerDialogState } from "@/types/sellers";
import { cn } from "@/lib/utils";

type SellerAction = (state: NonNullable<SellerDialogState>, trigger: HTMLButtonElement | null) => void;

export function SellerAvatar({ seller, size = "table" }: { seller: Seller; size?: "table" | "detail" }) {
  return <Avatar className={cn("size-12", size === "detail" && "size-16")}><AvatarImage src={seller.avatar} alt="" /><AvatarFallback>{sellerInitials(seller.name)}</AvatarFallback></Avatar>;
}

export function SellersTable({ sellers, onAction }: { sellers: Seller[]; onAction: SellerAction }) {
  return <Table aria-label="Vendedores da empresa" className="min-w-[900px]">
    <TableHeader><TableRow className="h-11 border-0 bg-muted hover:bg-muted">
      <TableHead className="w-[32%] rounded-l-sm">Vendedor</TableHead><TableHead className="w-[19%]">Etapa atual</TableHead><TableHead className="w-[10%] text-center">Treinos</TableHead><TableHead className="w-[11%] text-center">Paciência</TableHead><TableHead className="w-[11%] text-center">Vitórias</TableHead><TableHead className="w-[13%]">Último treino</TableHead><TableHead className="w-[4%] rounded-r-sm"><span className="sr-only">Ações</span></TableHead>
    </TableRow></TableHeader>
    <TableBody>{sellers.map((seller) => <TableRow key={seller.id} className="h-18">
      <TableCell><div className="flex items-center gap-3"><SellerAvatar seller={seller} /><div className="flex flex-col gap-1"><span className="whitespace-nowrap">{seller.name}</span><span className="text-xs text-muted-foreground">{seller.email}</span></div></div></TableCell>
      <TableCell><div className="flex items-center gap-3 whitespace-nowrap"><Badge variant="stage">N{seller.currentLevel}</Badge><span className="text-xs text-muted-foreground">{sellerStage(seller.currentLevel)}</span></div></TableCell>
      <TableCell className="text-center tabular-nums">{seller.attempts}</TableCell><TableCell className="text-center tabular-nums">{sellerPercent(seller.patience)}</TableCell><TableCell className="text-center tabular-nums">{sellerPercent(seller.winRate)}</TableCell><TableCell className="whitespace-nowrap text-xs text-muted-foreground">{sellerLastTraining(seller.lastTrainingAt)}</TableCell>
      <TableCell><SellerMenu seller={seller} onAction={onAction} /></TableCell>
    </TableRow>)}</TableBody>
  </Table>;
}

function SellerMenu({ seller, onAction }: { seller: Seller; onAction: SellerAction }) {
  const trigger = useRef<HTMLButtonElement>(null);
  return <DropdownMenu><DropdownMenuTrigger asChild><Button ref={trigger} variant="ghost" size="icon-sm" aria-label={`Ações de ${seller.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8} className="w-55 p-1.5">
      <DropdownMenuGroup><DropdownMenuItem className="min-h-9 gap-3 px-3" onSelect={() => onAction({ type: "view", seller }, trigger.current)}><UserRound />Ver vendedor</DropdownMenuItem><DropdownMenuItem className="min-h-9 gap-3 px-3" onSelect={() => onAction({ type: "edit", seller }, trigger.current)}><Pencil />Editar vendedor</DropdownMenuItem></DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup><DropdownMenuItem variant="destructive" className="min-h-9 gap-3 px-3" onSelect={() => onAction({ type: "delete", seller }, trigger.current)}><Trash2 />Excluir vendedor</DropdownMenuItem></DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}
