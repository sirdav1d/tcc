"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StepActions({
  backLabel = "Voltar",
  disabled,
  nextLabel = "Avançar",
  onBack,
  onNext,
}: {
  backLabel?: string;
  disabled?: boolean;
  nextLabel?: string;
  onBack?: () => void;
  onNext: () => void;
}) {
  return (
    <footer className="flex justify-end gap-2">
      {onBack ? <Button onClick={onBack} type="button" variant="outline"><ArrowLeft className="size-4" />{backLabel}</Button> : null}
      <Button disabled={disabled} onClick={onNext} type="button">{nextLabel}<ArrowRight className="size-4" /></Button>
    </footer>
  );
}
