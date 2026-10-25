"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { ArrowRight, Check, CircleAlert } from "lucide-react";
import { submitWarmupAction } from "@/actions/game";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { WARMUPS, WARMUP_VERSION } from "@/constants/warmups";
import type { UserJourney } from "@/types/domain";
import type { WarmupLevel, WarmupQuestion, WarmupResult } from "@/types/warmup";

export function WarmupWorkspace({ journey, onJourneyChanged, onAdvance, disabled = false, backAction }: {
  journey: UserJourney;
  onJourneyChanged: (journey: UserJourney) => void;
  onAdvance?: () => void;
  disabled?: boolean;
  backAction?: ReactNode;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<WarmupResult | null>(null);
  const [pending, startTransition] = useTransition();
  const questions = WARMUPS[journey.currentLevel as WarmupLevel];
  const complete = Boolean(result?.ok && result.grade.complete) || Boolean(journey.warmupCompletedLevels?.includes(journey.currentLevel));
  function submit() {
    if (pending || disabled) return;
    startTransition(async () => {
      try {
        const next = await submitWarmupAction({ levelId: journey.currentLevel, expectedJourneyVersion: journey.version, version: WARMUP_VERSION, answers });
        setResult(next);
        if (next.ok && next.grade.complete) onJourneyChanged(next.journey);
        if (!next.ok && next.journey) onJourneyChanged(next.journey);
      } catch { setResult({ ok: false, error: "Não foi possível conferir. Suas respostas foram preservadas." }); }
    });
  }
  return <section aria-label="Aquecimento" className="flex flex-1 flex-col"><Card variant="lesson">
    <CardHeader><CardTitle><h2>Prepare sua abordagem</h2></CardTitle><CardAction className="row-span-1 self-center"><Badge variant="secondary">{complete ? "Aquecimento concluído" : result?.ok ? "Revisar respostas" : `${questions.length} questões`}</Badge></CardAction></CardHeader>
    <SimulationScrollContent label="Questões do aquecimento">
      <FieldGroup>{questions.map((question, index) => <div key={question.id} className="flex flex-col gap-5">
        {index > 0 && <Separator />}
        <WarmupQuestionFields question={question} index={index} answer={answers[question.id] ?? ""} result={result} disabled={pending || disabled || complete}
          onAnswer={(value) => setAnswers((current) => ({ ...current, [question.id]: value }))} />
      </div>)}</FieldGroup>
      {result && <WarmupFeedback result={result} />}
    </SimulationScrollContent>
    <CardFooter className="flex-wrap border-0">
      {backAction ?? <p className="text-xs text-muted-foreground">{complete ? "Preparação confirmada. A tentativa pode começar." : "A simulação será liberada após a conferência."}</p>}
      {complete && onAdvance ? <Button className="ml-auto" disabled={pending || disabled} onClick={onAdvance}>Avançar<ArrowRight data-icon="inline-end" /></Button>
        : <Button className="ml-auto" disabled={pending || disabled || complete} onClick={submit}>{pending ? "Conferindo…" : "Conferir respostas"}<ArrowRight data-icon="inline-end" /></Button>}
    </CardFooter>
  </Card></section>;
}

function WarmupQuestionFields({ question, index, answer, result, disabled, onAnswer }: {
  question: WarmupQuestion; index: number; answer: string; result: WarmupResult | null; disabled: boolean; onAnswer: (value: string) => void;
}) {
  const id = useId();
  const invalid = Boolean(result?.ok && result.grade.incorrectIds.includes(question.id));
  const explanation = result?.ok ? result.explanations[question.id] : undefined;
  return <FieldSet disabled={disabled} className="gap-3">
    <FieldLegend variant="label" className="mb-3 font-normal" id={`${id}-question`}><span className="mr-2 text-muted-foreground" aria-hidden="true">0{index + 1}</span>{question.prompt}</FieldLegend>
    <RadioGroup aria-labelledby={`${id}-question`} aria-describedby={explanation ? `${id}-feedback` : undefined} aria-invalid={invalid}
      className="gap-3 sm:grid-cols-3" disabled={disabled} value={answer} onValueChange={onAnswer}>
      {question.options.map((option) => <FieldLabel key={option.id} variant="choice" htmlFor={`${id}-${option.id}`} className="h-full">
        <Field orientation="horizontal" data-disabled={disabled || undefined} data-invalid={invalid} data-checked={answer === option.id || undefined} className="h-full items-start">
          <RadioGroupItem id={`${id}-${option.id}`} value={option.id} aria-invalid={invalid} />
          <span className="text-[13px] leading-5 font-normal">{option.label}</span>
        </Field>
      </FieldLabel>)}
    </RadioGroup>
    {explanation && <FieldDescription className="text-xs" id={`${id}-feedback`}>{explanation}</FieldDescription>}
  </FieldSet>;
}

function WarmupFeedback({ result }: { result: WarmupResult }) {
  const complete = result.ok && result.grade.complete;
  return <Alert role={complete ? "status" : "alert"} variant={complete ? "success" : "destructive"}>
    {complete ? <Check /> : <CircleAlert />}
    <AlertDescription>{result.ok
      ? complete ? "Aquecimento concluído. Você pode continuar para a simulação." : "Há respostas a revisar. Confira as explicações e tente novamente."
      : result.error}</AlertDescription>
  </Alert>;
}
