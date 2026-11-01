"use client";

import { Fragment, useId, useState, useTransition, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { submitWarmupAction } from "@/actions/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { WARMUPS, WARMUP_VERSION } from "@/constants/warmups";
import type { UserJourney } from "@/types/domain";
import type { WarmupLevel, WarmupQuestion, WarmupResult } from "@/types/warmup";

const WARMUP_TOAST_ID = "warmup-result";

export function WarmupWorkspace({
  journey,
  onJourneyChanged,
  onAdvance,
  disabled = false,
  backAction,
  allowPractice = false,
}: {
  journey: UserJourney;
  onJourneyChanged: (journey: UserJourney) => void;
  onAdvance?: () => void;
  disabled?: boolean;
  backAction?: ReactNode;
  allowPractice?: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<WarmupResult | null>(null);
  const [pending, startTransition] = useTransition();
  const questions = WARMUPS[journey.currentLevel as WarmupLevel];
  const complete =
    Boolean(result?.ok && result.grade.complete) ||
    Boolean(journey.warmupCompletedLevels?.includes(journey.currentLevel));
  // Managers testing the levels keep answering after completion; the server regrades without changing the journey.
  const locked = complete && !allowPractice;
  // Progression needs the current answers to be all right: a locked result, or the last check while answering.
  const canAdvance = locked || Boolean(result?.ok && result.grade.complete);
  function submit() {
    if (pending || disabled) return;
    startTransition(async () => {
      try {
        const next = await submitWarmupAction({
          levelId: journey.currentLevel,
          expectedJourneyVersion: journey.version,
          version: WARMUP_VERSION,
          answers,
        });
        setResult(next);
        announceWarmupResult(next, questions.length);
        if (next.ok && next.grade.complete) onJourneyChanged(next.journey);
        if (!next.ok && next.journey) onJourneyChanged(next.journey);
      } catch {
        const failure: WarmupResult = { ok: false, error: "Não foi possível conferir. Suas respostas foram preservadas." };
        setResult(failure);
        announceWarmupResult(failure, questions.length);
      }
    });
  }
  return (
    <section aria-label="Aquecimento" className="flex flex-1 flex-col">
      <Card variant="lesson">
        <CardHeader>
          <CardTitle>
            <h2>Prepare sua abordagem</h2>
          </CardTitle>
          <CardAction className="row-span-1 self-center">
            <Badge variant="secondary">
              {warmupBadge(complete, result, questions.length)}
            </Badge>
          </CardAction>
        </CardHeader>
        <SimulationScrollContent label="Questões do aquecimento">
          {/* Questions and separators share the free height evenly; explanations shrink it instead of scrolling. */}
          <FieldGroup className="flex-1 justify-between">
            {questions.map((question, index) => (
              <Fragment key={question.id}>
                {index > 0 && <Separator />}
                <WarmupQuestionFields
                  question={question}
                  index={index}
                  answer={answers[question.id] ?? ""}
                  result={result}
                  disabled={pending || disabled || locked}
                  onAnswer={(value) => {
                    setAnswers((current) => ({
                      ...current,
                      [question.id]: value,
                    }));
                    // A changed answer is no longer the confirmed set, so a passed check stops allowing progression.
                    if (result?.ok && result.grade.complete) setResult(null);
                  }}
                />
              </Fragment>
            ))}
          </FieldGroup>
        </SimulationScrollContent>
        <WarmupFooter
          backAction={backAction}
          complete={complete}
          canSubmit={!locked}
          canAdvance={canAdvance && Boolean(onAdvance)}
          busy={pending || disabled}
          checking={pending}
          onSubmit={submit}
          onAdvance={onAdvance}
        />
      </Card>
    </section>
  );
}

function warmupBadge(complete: boolean, result: WarmupResult | null, total: number) {
  if (complete) return "Aquecimento concluído";
  return result?.ok ? "Revisar respostas" : `${total} questões`;
}

function WarmupFooter({ backAction, complete, canSubmit, canAdvance, busy, checking, onSubmit, onAdvance }: {
  backAction?: ReactNode;
  complete: boolean;
  canSubmit: boolean;
  canAdvance: boolean;
  busy: boolean;
  checking: boolean;
  onSubmit: () => void;
  onAdvance?: () => void;
}) {
  return (
    <CardFooter className="flex-wrap border-0">
      {backAction ?? (
        <p className="text-xs text-muted-foreground">
          {complete ? "Preparação confirmada. A tentativa pode começar." : "A simulação será liberada após a conferência."}
        </p>
      )}
      {/* While progression is open, checking again becomes the secondary action next to Avançar. */}
      {canSubmit && (
        <Button className={canAdvance ? undefined : "ml-auto"} variant={canAdvance ? "outline" : "default"} disabled={busy} onClick={onSubmit}>
          {checking ? "Conferindo…" : "Conferir respostas"}
          {!canAdvance && <ArrowRight data-icon="inline-end" />}
        </Button>
      )}
      {canAdvance && (
        <Button className="ml-auto" disabled={busy} onClick={onAdvance}>
          Avançar
          <ArrowRight data-icon="inline-end" />
        </Button>
      )}
    </CardFooter>
  );
}

function WarmupQuestionFields({
  question,
  index,
  answer,
  result,
  disabled,
  onAnswer,
}: {
  question: WarmupQuestion;
  index: number;
  answer: string;
  result: WarmupResult | null;
  disabled: boolean;
  onAnswer: (value: string) => void;
}) {
  const id = useId();
  const invalid = Boolean(
    result?.ok && result.grade.incorrectIds.includes(question.id),
  );
  const explanation = result?.ok ? result.explanations[question.id] : undefined;
  return (
    <FieldSet disabled={disabled} className="gap-3">
      <FieldLegend
        variant="label"
        className="mb-2 font-normal"
        id={`${id}-question`}
      >
        <span className="mr-2 text-muted-foreground" aria-hidden="true">
          0{index + 1}
        </span>
        {question.prompt}
      </FieldLegend>
      <RadioGroup
        aria-labelledby={`${id}-question`}
        aria-describedby={explanation ? `${id}-feedback` : undefined}
        aria-invalid={invalid}
        className="gap-3 sm:grid-cols-3"
        disabled={disabled}
        value={answer}
        onValueChange={onAnswer}
      >
        {question.options.map((option) => (
          <FieldLabel
            key={option.id}
            variant="choice"
            htmlFor={`${id}-${option.id}`}
            // Compact cards: the shared choice style reserves 88px, which pushes three questions past the panel.
            className="h-full *:data-[slot=field]:min-h-0 *:data-[slot=field]:p-3"
          >
            <Field
              orientation="horizontal"
              data-disabled={disabled || undefined}
              data-invalid={invalid}
              data-checked={answer === option.id || undefined}
              className="h-full items-start"
            >
              {/* 16px radio on a 20px line: 2px centers the line box, 1px more matches the optical center of lowercase text. */}
              <RadioGroupItem
                id={`${id}-${option.id}`}
                value={option.id}
                aria-invalid={invalid}
                className="mt-[4px]"
              />
              <span className="text-[13px] leading-5 font-normal">
                {option.label}
              </span>
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
      {explanation && (
        <FieldDescription className="text-xs" id={`${id}-feedback`}>
          {explanation}
        </FieldDescription>
      )}
    </FieldSet>
  );
}

// The overall result of a check is a toast; explanations stay next to each question.
function announceWarmupResult(result: WarmupResult, total: number) {
  if (!result.ok) {
    toast.error(result.error, { id: WARMUP_TOAST_ID });
    return;
  }
  if (result.grade.complete) {
    toast.success("Tudo certo! Aquecimento concluído. Você já pode seguir para a simulação.", { id: WARMUP_TOAST_ID });
    return;
  }
  const wrong = result.grade.incorrectIds.length;
  toast.error(`${wrong} de ${total} ${wrong === 1 ? "resposta precisa" : "respostas precisam"} de revisão. Leia as explicações e tente de novo.`, { id: WARMUP_TOAST_ID });
}
