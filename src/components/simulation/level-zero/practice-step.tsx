"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { LearningQuestion } from "@/types/level-zero";

export function PracticeStep({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Pratique a qualificação</DialogTitle>
        <DialogDescription>Associe as evidências e escolha como conduzir a conversa. Confira as explicações e tente de novo quando precisar, sem punição.</DialogDescription>
      </DialogHeader>
      <div className="space-y-5">
        {progress.questions.map((question) => <PracticeQuestion key={question.id} progress={progress} question={question} />)}
      </div>
      {progress.answersChecked && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {progress.matchScore === progress.questions.length
            ? "Todas as situações resolvidas. Você pode concluir ou revisar os fundamentos."
            : `${progress.matchScore} de ${progress.questions.length} situações resolvidas. Leia as explicações, ajuste suas escolhas e confira novamente.`}
        </p>
      )}
      <footer className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => progress.setStep("methodologyCards")} type="button" variant="outline"><ArrowLeft className="size-4" />Revisar cards</Button>
        <Button onClick={progress.checkAnswers} type="button" variant="outline">Conferir respostas</Button>
        <Button disabled={!progress.canComplete} onClick={progress.openCompletionStep} type="button">Concluir<ArrowRight className="size-4" /></Button>
      </footer>
    </>
  );
}

function PracticeQuestion({ question, progress }: { question: LearningQuestion; progress: LevelZeroProgress }) {
  const correct = progress.answers[question.id] === question.answer;
  const feedbackId = `feedback-${question.id}`;

  return (
    <div className="space-y-2 rounded-md border bg-background p-4">
      <label className="grid gap-2 text-sm font-medium">
        {question.prompt}
        <select
          aria-describedby={progress.answersChecked ? feedbackId : undefined}
          aria-invalid={progress.answersChecked && !correct}
          className="min-h-11 w-full min-w-0 rounded-md border bg-card p-2"
          onChange={(event) => progress.updateAnswer(question.id, event.target.value)}
          value={progress.answers[question.id] ?? ""}
        >
          <option value="">Selecione uma resposta</option>
          {question.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {progress.answersChecked && (
        <p id={feedbackId} className="text-sm leading-6 text-muted-foreground">
          <strong>{correct ? "Correto. " : "Vamos revisar. "}</strong>{question.explanation}
        </p>
      )}
    </div>
  );
}
