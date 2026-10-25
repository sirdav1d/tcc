"use client";

import { CircleAlert, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { COMPANY_CONTEXT_DELETE_LABEL } from "@/constants/tenant-config";

type CompanyContextDeleteDialogProps = {
  open: boolean;
  pending: boolean;
  error: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

export function CompanyContextDeleteDialog({
  open, pending, error, onOpenChange, onConfirm, onCloseAutoFocus,
}: CompanyContextDeleteDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={(event) => { if (pending) event.preventDefault(); }}
      >
        <AlertDialogHeader>
          <AlertDialogMedia><Trash2 aria-hidden="true" /></AlertDialogMedia>
          <AlertDialogTitle>Excluir todo o contexto da empresa?</AlertDialogTitle>
          <AlertDialogDescription>
            As informações do resumo e a conversa atual serão apagadas. Você precisará configurar o contexto novamente para iniciar novos treinos.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <Button variant="destructive-solid" disabled={pending} onClick={onConfirm}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Excluindo..." : COMPANY_CONTEXT_DELETE_LABEL}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
