"use client";

import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

// Changing the stage ends the attempt for good, so a conversation that already started asks first.
export function LeaveConversationDialog({ open, leadName, onCancel, onConfirm }: {
  open: boolean;
  leadName: string | null | undefined;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Encerrar a conversa com {leadName ?? "o lead"}?</AlertDialogTitle>
          <AlertDialogDescription>
            Ao trocar de etapa, esta conversa termina e você não consegue voltar a ela.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Continuar a conversa</AlertDialogCancel>
          <Button onClick={onConfirm}>Encerrar a conversa</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
