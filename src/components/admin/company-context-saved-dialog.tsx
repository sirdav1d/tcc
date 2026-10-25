"use client";

import { SIMULATOR_PATH } from "@/constants/simulation";
import type { RefObject } from "react";
import Link from "next/link";
import { ArrowRight, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const celebrationOptions = { particleCount: 80, spread: 70, origin: { y: 0.45 }, disableForReducedMotion: true };
const celebrationGlobalOptions = { resize: true, useWorker: false, disableForReducedMotion: true };

export function CompanyContextSavedDialog({ open, onOpenChange, returnFocusRef }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef: RefObject<HTMLTextAreaElement | null>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-6 sm:max-w-md" onCloseAutoFocus={(event) => {
        event.preventDefault();
        returnFocusRef.current?.focus({ preventScroll: true });
      }}>
        {open ? <Confetti aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" options={celebrationOptions} globalOptions={celebrationGlobalOptions} /> : null}
        <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <PartyPopper aria-hidden="true" className="size-7" />
        </div>
        <DialogHeader>
          <DialogTitle className="text-2xl font-semibold">Contexto salvo!</DialogTitle>
          <DialogDescription>As informações da sua empresa estão prontas para personalizar os treinos. Continue no simulador a partir da sua etapa atual.</DialogDescription>
        </DialogHeader>
        <Button asChild className="mt-2 w-full">
          <Link href={SIMULATOR_PATH}>Ir para o treino<ArrowRight aria-hidden="true" /></Link>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
