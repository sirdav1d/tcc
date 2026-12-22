"use client";

import { useId } from "react";
import { ArrowLeft, ArrowRight, Check, CircleAlert } from "lucide-react";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { QuestionProgress } from "@/components/simulation/question-progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function FoundationPractice({ progress }: { progress: LevelZeroProgress }) {
  const id = useId();
  const { practice } = progress;
  return <div className="flex flex-1 flex-col gap-6">
    <QuestionProgress unit="Questão" label="Progresso das questões" current={practice.index} items={progress.questions.map((question) => ({ id: question.id, resolved: Boolean(practice.checked[question.id]) && practice.answers[question.id] === question.answer }))} />
    <div className="grid flex-1 items-center gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-6">
        <h2 className="font-heading text-2xl leading-snug font-semibold text-balance" id={`${id}-question`} tabIndex={-1}>{practice.question.prompt}</h2>
        <RadioGroup aria-labelledby={`${id}-question`} aria-describedby={practice.isChecked ? `${id}-feedback` : undefined} aria-invalid={practice.isChecked && !practice.correct} value={practice.answers[practice.question.id] ?? ""} onValueChange={(value) => practice.updateAnswer(practice.question.id, value)}>
          {practice.question.options.map((option) => <FieldLabel htmlFor={`${id}-${option.value}`} key={option.value}>
            <Field orientation="horizontal" data-invalid={practice.isChecked && !practice.correct}>
              <RadioGroupItem id={`${id}-${option.value}`} value={option.value} aria-invalid={practice.isChecked && !practice.correct} />
              <span>{option.label}</span>
            </Field>
          </FieldLabel>)}
        </RadioGroup>
        {practice.isChecked && <Alert role="status" id={`${id}-feedback`} variant={practice.correct ? "success" : "destructive"}>
          {practice.correct ? <Check aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}<AlertDescription><strong>{practice.correct ? "Correto. " : "Vamos revisar. "}</strong>{practice.question.explanation}</AlertDescription>
        </Alert>}
      </div>
      <div className="hidden min-w-0 items-center justify-center lg:flex" aria-hidden="true">
        <TrainingIllustration kind="foundationsPractice" className="h-[clamp(240px,36svh,380px)] w-full max-w-100 object-contain" sizes="(min-width: 1024px) 32vw, 0px" />
      </div>
    </div>
  </div>;
}

export function FoundationPracticeActions({ progress }: { progress: LevelZeroProgress }) {
  const { practice } = progress;
  function advance() {
    if (!practice.canAdvance) practice.checkAnswer();
    else if (practice.isLast) progress.openCompletionStep();
    else practice.next();
  }
  return <>
    <Button variant="link" onClick={() => practice.index === 0 ? progress.setStep("leadForm") : practice.previous()}><ArrowLeft data-icon="inline-start" />Voltar</Button>
    <Button className="ml-auto" disabled={!practice.hasAnswer || (practice.isLast && practice.canAdvance && !progress.canComplete)} onClick={advance}>
      {practice.canAdvance ? practice.isLast ? "Concluir" : "Próxima" : "Conferir resposta"}<ArrowRight data-icon="inline-end" />
    </Button>
  </>;
}
