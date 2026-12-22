"use client";

import { useState, useTransition, type ReactNode, type RefObject } from "react";
import { Trash2 } from "lucide-react";
import { removeSellerAction } from "@/actions/sellers";
import { ScoreBand, ScoreRing } from "@/components/admin/score-ring";
import { SellerForm } from "@/components/admin/seller-form";
import { SellerAvatar } from "@/components/admin/sellers-table";
import { SellerPerformanceEmpty } from "@/components/admin/seller-performance-empty";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { analyticsPeriodLabel } from "@/helpers/analytics/period-label";
import { SELLERS_MEMBER_LIMIT, SELLER_SCORE_MIN_ATTEMPTS } from "@/constants/sellers";
import { applySellerMutation, sellerCompactDuration, sellerLastTraining, sellerPercent, sellerStage } from "@/helpers/sellers";
import { cn } from "@/lib/utils";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { Seller, SellerActionResult, SellerDialogState, SellerScore } from "@/types/sellers";

type Props = { state: SellerDialogState; sellers: Seller[]; range: AnalyticsDateRange; onChange: (state: SellerDialogState) => void; onSellersChange?: (sellers: Seller[]) => void; onNotice: (message: string) => void; focusTarget: RefObject<HTMLButtonElement | null> };

export function SellerDialogs({ state, sellers, range, onChange, onSellersChange, onNotice, focusTarget }: Props) {
  const [busy, setBusy] = useState(false);
  const [lastState, setLastState] = useState(state);
  if (state && state !== lastState) setLastState(state);
  const content = state ?? lastState;
  function complete(result: Extract<SellerActionResult, { ok: true }>) {
    if (!state) return;
    onSellersChange?.(applySellerMutation(sellers, state, result));
    onChange(null);
    onNotice(result.mode === "demo" ? "Prévia local atualizada. As alterações não foram salvas e nenhum e-mail foi enviado." : state.type === "create" ? "Vendedor cadastrado. O convite para definir a senha foi enviado." : state.type === "delete" ? "Acesso removido. Os registros de treinamento foram preservados." : "Dados do vendedor atualizados.");
  }
  const restoreFocus = (event: Event) => { event.preventDefault(); const target = focusTarget.current?.isConnected ? focusTarget.current : document.querySelector<HTMLButtonElement>("[data-create-seller]"); target?.focus(); };
  if (content?.type === "delete") return <RemoveSellerDialog open={state?.type === "delete"} seller={content.seller} onCancel={() => onChange(null)} onComplete={complete} onCloseAutoFocus={restoreFocus} />;
  return <Dialog open={state !== null} onOpenChange={(open) => { if (!open && !busy) onChange(null); }}><DialogContent variant="management" onCloseAutoFocus={restoreFocus} onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }} onPointerDownOutside={(event) => { if (busy) event.preventDefault(); }} onInteractOutside={(event) => { if (busy) event.preventDefault(); }}>
    {content?.type === "view" ? <SellerDetails seller={content.seller} range={range} onClose={() => onChange(null)} onEdit={() => onChange({ type: "edit", seller: content.seller })} /> : content && <SellerForm key={content.type} seller={content.type === "edit" ? content.seller : undefined} canCreate={sellers.length < SELLERS_MEMBER_LIMIT} existingEmails={sellers.map(({ email }) => email.toLowerCase())} onCancel={() => onChange(null)} onComplete={complete} onBusy={setBusy} />}
  </DialogContent></Dialog>;
}

function SellerDetails({ seller, range, onClose, onEdit }: { seller: Seller; range: AnalyticsDateRange; onClose: () => void; onEdit: () => void }) {
  const metrics = [["Treinos", seller.attempts], ["Vitórias", sellerPercent(seller.winRate)], ["Mensagens até concluir", seller.averageMessages ?? "—"], ["Tempo até concluir", sellerCompactDuration(seller.averageActiveMs)]];
  return <>
    <DialogHeader><DialogTitle>Dados do vendedor</DialogTitle><DialogDescription className="sr-only">Dados cadastrais e desempenho no período selecionado.</DialogDescription></DialogHeader>
    <div className="flex min-w-0 items-center gap-4"><SellerAvatar seller={seller} size="detail" /><div className="flex min-w-0 flex-col gap-1.5"><h3 className="font-heading text-lg font-semibold">{seller.name}</h3><p className="text-[13px] break-all text-muted-foreground">{seller.email}</p><Badge variant="stage" className="w-fit">Vendedor</Badge></div></div>
    <Separator />
    <div className="flex flex-col gap-6 sm:flex-row sm:gap-8">
      {(seller.attempts > 0 || seller.overall) && <SellerOverall overall={seller.overall} />}
      <PerformanceBlock title="Desempenho no período" scope={analyticsPeriodLabel(range)} className="min-w-0 flex-1">
        {seller.attempts === 0 ? <SellerPerformanceEmpty /> : <dl className="grid grid-cols-2 gap-x-4 gap-y-5">{metrics.map(([label, value]) => <div className="flex flex-col gap-1" key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-heading text-2xl leading-tight font-semibold tabular-nums">{value}</dd></div>)}</dl>}
      </PerformanceBlock>
    </div>
    <dl className="flex flex-col gap-4"><div className="flex justify-between gap-4"><dt className="text-xs text-muted-foreground">Etapa atual</dt><dd className="text-right text-[13px]">{sellerStage(seller.currentLevel)}</dd></div><div className="flex justify-between gap-4"><dt className="text-xs text-muted-foreground">Último treino</dt><dd className="text-right text-[13px]">{!seller.lastTrainingAt && seller.overall ? "Fora deste período" : sellerLastTraining(seller.lastTrainingAt)}</dd></div></dl>
    <DialogFooter><Button data-action="cancel" variant="outline" onClick={onClose}>Fechar</Button><Button onClick={onEdit}>Editar vendedor</Button></DialogFooter>
  </>;
}

function SellerOverall({ overall }: { overall: SellerScore | null }) {
  return <PerformanceBlock title="Overall" scope="Todos os treinos" className="shrink-0">
    {overall
      ? <div className="flex w-fit flex-col items-center gap-3"><ScoreRing rating={overall} label="Overall do vendedor" className="size-28" valueClassName="text-4xl" /><ScoreBand rating={overall} /></div>
      : <p className="text-sm text-muted-foreground sm:w-28">Disponível a partir de {SELLER_SCORE_MIN_ATTEMPTS} treinos.</p>}
  </PerformanceBlock>;
}

function PerformanceBlock({ title, scope, className, children }: { title: string; scope: string; className?: string; children: ReactNode }) {
  return <section aria-label={title} className={cn("flex flex-col gap-4", className)}><div className="flex flex-col gap-1"><h3 className="font-medium">{title}</h3><p className="text-xs text-muted-foreground">{scope}</p></div>{children}</section>;
}

function RemoveSellerDialog({ open, seller, onCancel, onComplete, onCloseAutoFocus }: { open: boolean; seller: Seller; onCancel: () => void; onComplete: (result: Extract<SellerActionResult, { ok: true }>) => void; onCloseAutoFocus: (event: Event) => void }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function remove() {
    if (pending) return;
    setError("");
    startTransition(async () => { try { const result = await removeSellerAction({ id: seller.id }); if (result.ok) onComplete(result); else setError(result.error); } catch { setError("Não foi possível excluir. Tente novamente."); } });
  }
  return <AlertDialog open={open} onOpenChange={(open) => { if (!open && !pending) { setError(""); onCancel(); } }}><AlertDialogContent onCloseAutoFocus={onCloseAutoFocus} onEscapeKeyDown={(event) => { if (pending) event.preventDefault(); }}>
    <AlertDialogHeader><AlertDialogMedia><Trash2 /></AlertDialogMedia><AlertDialogTitle>Excluir {seller.name}?</AlertDialogTitle><AlertDialogDescription>Este vendedor perderá o acesso ao simulador desta empresa.</AlertDialogDescription><p className="text-xs text-muted-foreground">Os registros de treinamento serão preservados.</p></AlertDialogHeader>
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    <AlertDialogFooter><AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel><Button variant="destructive-solid" disabled={pending} onClick={remove}>{pending && <Spinner data-icon="inline-start" />}Excluir vendedor</Button></AlertDialogFooter>
  </AlertDialogContent></AlertDialog>;
}
