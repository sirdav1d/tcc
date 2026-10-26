"use client";

import { useState, useTransition, type RefObject } from "react";
import { Trash2 } from "lucide-react";
import { removeSellerAction } from "@/actions/sellers";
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
import { SELLERS_MEMBER_LIMIT } from "@/constants/sellers";
import { applySellerMutation, sellerDuration, sellerLastTraining, sellerPercent, sellerStage } from "@/helpers/sellers";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { Seller, SellerActionResult, SellerDialogState } from "@/types/sellers";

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
  return <>
    <DialogHeader><DialogTitle>Dados do vendedor</DialogTitle><DialogDescription className="sr-only">Dados cadastrais e desempenho no período selecionado.</DialogDescription></DialogHeader>
    <div className="flex min-w-0 items-center gap-4"><SellerAvatar seller={seller} size="detail" /><div className="flex min-w-0 flex-col gap-1.5"><h3 className="font-heading text-lg font-semibold">{seller.name}</h3><p className="text-[13px] break-all text-muted-foreground">{seller.email}</p><Badge variant="stage" className="w-fit">Vendedor</Badge></div></div>
    <Separator />
    <div className="flex flex-col gap-4"><div className="flex flex-col gap-1"><h3 className="font-medium">Desempenho no período</h3><p className="text-xs text-muted-foreground">{analyticsPeriodLabel(range)}</p></div>{seller.attempts === 0 ? <SellerPerformanceEmpty /> : <dl className="grid grid-cols-2 gap-4">{[["Treinos", seller.attempts], ["Vitórias", sellerPercent(seller.winRate)], ["Mensagens até concluir", seller.averageMessages ?? "—"], ["Tempo até concluir", sellerDuration(seller.averageActiveMs)]].map(([label, value]) => <div className="flex flex-col gap-2" key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-heading text-[28px] leading-tight font-semibold">{value}</dd></div>)}</dl>}</div>
    <dl className="flex flex-col gap-4"><div className="flex justify-between gap-4"><dt className="text-xs text-muted-foreground">Etapa atual</dt><dd className="text-right text-[13px]">N{seller.currentLevel} · {sellerStage(seller.currentLevel)}</dd></div><div className="flex justify-between gap-4"><dt className="text-xs text-muted-foreground">Último treino</dt><dd className="text-right text-[13px]">{sellerLastTraining(seller.lastTrainingAt)}</dd></div></dl>
    <DialogFooter><Button data-action="cancel" variant="outline" onClick={onClose}>Fechar</Button><Button onClick={onEdit}>Editar vendedor</Button></DialogFooter>
  </>;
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
