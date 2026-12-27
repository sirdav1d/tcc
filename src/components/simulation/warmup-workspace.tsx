"use client";

import type { ReactNode } from "react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { LessonHeader } from "@/components/simulation/lesson-header";
import { QuestionProgress } from "@/components/simulation/question-progress";
import { WarmupSituation } from "@/components/simulation/warmup-situation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { useLevelTwoMaterial } from "@/hooks/use-level-two-material";
import { useWarmupPractice, type WarmupPractice } from "@/hooks/use-warmup-practice";
import type { GameLevelId, UserJourney } from "@/types/domain";
import type { WarmupQuestion } from "@/types/warmup";

type WarmupProps = {
  journey: UserJourney;
  onJourneyChanged: (journey: UserJourney) => void;
  onAdvance?: () => void;
  disabled?: boolean;
  backAction?: ReactNode;
  allowPractice?: boolean;
};

export function WarmupWorkspace(props: WarmupProps) {
  // Levels two and three situations come from the company material; the other levels keep their fixed warmup.
  const level = props.journey.currentLevel;
  const material = useLevelTwoMaterial(level === 2 || level === 3 ? level : null);
  if (material.status === "loading") return <WarmupPreparing levelId={props.journey.currentLevel} backAction={props.backAction} />;
  return <WarmupCard {...props} situations={material.status === "ready" ? material.view.questions : undefined} />;
}

function WarmupCard({ journey, onJourneyChanged, onAdvance, disabled = false, backAction, allowPractice = false, situations }: WarmupProps & { situations?: WarmupQuestion[] }) {
  const practice = useWarmupPractice(journey, onJourneyChanged, situations);
  const wasCompleted = Boolean(journey.warmupCompletedLevels?.includes(journey.currentLevel));
  // A seller who comes back sees the finished warmup; managers testing the levels answer it again.
  const showSummary = wasCompleted && !allowPractice && !practice.isComplete;
  return (
    <section aria-label="Aquecimento" className="flex flex-1 flex-col">
      {/* The card grows with the explanation, so the situation never scrolls inside it. */}
      <Card variant="lesson" className="h-auto min-h-(--simulation-panel-height)">
        <LessonHeader levelId={journey.currentLevel} title="O que você faria?" description={showSummary ? "Reveja as três situações que você resolveu ou avance para a simulação." : "Três situações rápidas para treinar antes da simulação. Se errar, leia a explicação e tente de novo."}>
          {showSummary
            ? <Badge variant="secondary">Aquecimento concluído</Badge>
            : <QuestionProgress unit="Situação" label="Progresso das situações" current={practice.index} items={practice.progress} />}
        </LessonHeader>
        <CardContent>
          <div className="flex flex-1 flex-col px-(--card-spacing) pb-3">
            {showSummary ? <WarmupSummary questions={practice.questions} /> : <WarmupSituation practice={practice} disabled={practice.isChecking || disabled} />}
          </div>
        </CardContent>
        <CardFooter className="flex-wrap border-0">
          {backAction ?? <p className="text-xs text-muted-foreground">{showSummary || practice.isComplete ? "Tudo pronto. Você já pode ir para a simulação." : "Acerte as três situações para liberar a simulação."}</p>}
          <WarmupAction practice={practice} canAdvance={showSummary || practice.isComplete} disabled={disabled} onAdvance={onAdvance} />
        </CardFooter>
      </Card>
    </section>
  );
}

function WarmupPreparing({ levelId, backAction }: { levelId: GameLevelId; backAction?: ReactNode }) {
  return (
    <section aria-label="Aquecimento" className="flex flex-1 flex-col">
      <Card variant="lesson" className="h-auto min-h-(--simulation-panel-height)">
        <LessonHeader levelId={levelId} title="O que você faria?" description="As situações deste treino são preparadas com o contexto da sua empresa." />
        <CardContent>
          <p role="status" className="px-(--card-spacing) pb-3 text-sm text-muted-foreground">Aguarde um instante enquanto as situações são preparadas.</p>
        </CardContent>
        <CardFooter className="flex-wrap border-0">{backAction}</CardFooter>
      </Card>
    </section>
  );
}

function WarmupAction({ practice, canAdvance, disabled, onAdvance }: { practice: WarmupPractice; canAdvance: boolean; disabled: boolean; onAdvance?: () => void }) {
  if (canAdvance) return onAdvance && <Button className="ml-auto" disabled={disabled || practice.isChecking} onClick={onAdvance}>Avançar<ArrowRight data-icon="inline-end" /></Button>;
  if (practice.isCorrect) return <Button className="ml-auto" disabled={disabled} onClick={practice.next}>Próxima situação<ArrowRight data-icon="inline-end" /></Button>;
  return <Button className="ml-auto" disabled={disabled || practice.isChecking || practice.isChecked || !practice.answer} onClick={practice.check}>{practice.isChecking ? "Conferindo…" : "Conferir resposta"}<ArrowRight data-icon="inline-end" /></Button>;
}

function WarmupSummary({ questions }: { questions: WarmupQuestion[] }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <h3 className="font-heading text-xl font-semibold">Você acertou as três situações</h3>
      <ul aria-label="Situações concluídas" className="flex flex-col divide-y rounded-lg border">
        {questions.map(({ id, leadQuote, situation, prompt }) => (
          <li key={id} className="flex gap-3 px-5 py-4 text-sm leading-6">
            <CircleCheck aria-hidden="true" className="h-lh w-4 shrink-0 text-success" />
            <div className="flex min-w-0 flex-col"><p className="font-medium">{leadQuote ? `“${leadQuote}”` : situation}</p><p className="text-muted-foreground">{leadQuote ? situation : prompt}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}
