"use client";

import { useId } from "react";
import { Check, CircleAlert, ClipboardCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { StepActions } from "@/components/simulation/level-zero/step-actions";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function PracticeStep({ progress }: { progress: LevelZeroProgress }) {
  const { practice } = progress;
  function goBack() {
    if (practice.index === 0) progress.setStep("leadForm");
    else practice.previous();
  }
  function advance() {
    if (!practice.canAdvance) practice.checkAnswer();
    else if (practice.isLast) progress.openCompletionStep();
    else practice.next();
  }
  const nextLabel = practice.canAdvance ? (practice.isLast ? "Concluir" : "Próxima") : "Conferir resposta";
  const disabled = !practice.hasAnswer || (practice.isLast && practice.canAdvance && !progress.canComplete);
  return <>
    <DialogHeader className="flex-row items-center gap-2 pr-6">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-primary/10 text-primary"><ClipboardCheck className="size-4" /></div>
      <DialogTitle>Pratique a qualificação</DialogTitle>
    </DialogHeader>
    <DialogDescription className="sr-only">Responda e confira uma questão por vez. Você pode voltar para revisar suas respostas.</DialogDescription>
    <PracticeProgress progress={progress} />
    <PracticeQuestion progress={progress} />
    <StepActions onBack={goBack} onNext={advance} nextLabel={nextLabel} disabled={disabled} />
  </>;
}

function PracticeProgress({ progress }: { progress: LevelZeroProgress }) {
  const { practice, questions } = progress;
  return <div className="space-y-2">
    <p className="text-xs text-muted-foreground" aria-live="polite">Questão {practice.index + 1} de {questions.length}</p>
    <ol className="flex gap-2" aria-label="Progresso das questões">
      {questions.map((question, index) => {
        const current = index === practice.index;
        const resolved = practice.checked[question.id] && practice.answers[question.id] === question.answer;
        return <li key={question.id} aria-current={current ? "step" : undefined}
          className={`flex size-7 items-center justify-center rounded-full border text-xs font-medium ${current ? "border-primary bg-primary text-primary-foreground" : resolved ? "border-primary/30 bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>
          <span aria-hidden="true">{index + 1}</span>
          <span className="sr-only">Questão {index + 1}: {current ? "atual" : resolved ? "concluída" : "pendente"}</span>
        </li>;
      })}
    </ol>
  </div>;
}

function PracticeQuestion({ progress }: { progress: LevelZeroProgress }) {
  const { practice } = progress;
  const { question } = practice;
  const feedbackId = useId();
  return <div className="space-y-3">
    <label className="grid gap-3 text-sm font-medium leading-6">
      {question.prompt}
      <select aria-describedby={practice.isChecked ? feedbackId : undefined} aria-invalid={practice.isChecked && !practice.correct}
        className="min-h-11 w-full min-w-0 rounded-md border bg-card p-2"
        onChange={(event) => practice.updateAnswer(question.id, event.target.value)} value={practice.answers[question.id] ?? ""}>
        <option value="">Selecione uma resposta</option>
        {question.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
    {practice.isChecked && <Alert id={feedbackId} role="status" variant={practice.correct ? "success" : "destructive"}>
      {practice.correct ? <Check aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
      <AlertDescription><strong>{practice.correct ? "Correto. " : "Vamos revisar. "}</strong>{question.explanation}</AlertDescription>
    </Alert>}
  </div>;
}
