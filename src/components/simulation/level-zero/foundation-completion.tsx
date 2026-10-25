"use client";

import { ArrowLeft, ArrowRight, Check, CircleAlert } from "lucide-react";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { LevelZeroNextLevelAction } from "@/types/level-zero";

export function FoundationCompletion({ progress, nextLevelAction }: { progress: LevelZeroProgress; nextLevelAction?: LevelZeroNextLevelAction }) {
  return <Empty variant="conversation">
    <EmptyHeader>
      <EmptyMedia><TrainingIllustration className="size-[clamp(180px,28svh,260px)] object-contain" kind="foundationsComplete" sizes="260px" /></EmptyMedia>
      <EmptyTitle><h2 tabIndex={-1}>Pronto para conversar com um lead?</h2></EmptyTitle>
      <EmptyDescription className="max-w-2xl text-base">Você revisou DiSC e BANT, praticou o CRM e resolveu os exercícios. Agora, vai aplicar isso em uma conversa simulada.</EmptyDescription>
    </EmptyHeader>
    <div className="flex gap-3">{["DiSC", "BANT", "CRM"].map((label) => <Badge key={label} variant="secondary"><Check data-icon="inline-start" />{label}</Badge>)}</div>
    {nextLevelAction && <EmptyContent className="max-w-xl gap-4 pt-2">
      <Button size="lg" disabled={!progress.canComplete || progress.isPending || nextLevelAction.isPending} onClick={(event) => nextLevelAction.onAdvance(event.currentTarget)}>
        {progress.isPending || nextLevelAction.isPending ? <><Spinner data-icon="inline-start" />Avançando…</> : <>Avançar para o nível 1<ArrowRight data-icon="inline-end" /></>}
      </Button>
      {nextLevelAction.error && <Alert variant="destructive"><CircleAlert /><AlertDescription>{nextLevelAction.error}</AlertDescription></Alert>}
    </EmptyContent>}
  </Empty>;
}

export function FoundationCompletionActions({ progress, onExitReview, reviewReturnLabel = "Voltar à arena" }: { progress: LevelZeroProgress; onExitReview?: () => void; reviewReturnLabel?: string }) {
  function reviewAnswers() { progress.setStep("practice"); }
  return <div className="flex w-full flex-wrap items-center justify-between gap-4">
    <Button variant="link" onClick={onExitReview ?? reviewAnswers}><ArrowLeft data-icon="inline-start" />{onExitReview ? reviewReturnLabel : "Revisar respostas"}</Button>
    <p role="status" className="sr-only">{progress.status}</p>
    {onExitReview && <Button variant="link" onClick={reviewAnswers}>Revisar respostas</Button>}
  </div>;
}
