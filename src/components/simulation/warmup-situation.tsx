"use client";

import { useEffect, useId, useRef } from "react";
import { Check, CircleAlert, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Field, FieldLabel } from "@/components/ui/field";
import { Message, MessageAvatar } from "@/components/ui/message";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PROFILE_AVATARS } from "@/constants/profile-avatars";
import { pick, stableHash } from "@/helpers/game/personas";
import { getProfileAvatar } from "@/helpers/profile-avatar";
import type { WarmupPractice } from "@/hooks/use-warmup-practice";
import { cn } from "@/lib/utils";
import type { WarmupQuestion } from "@/types/warmup";

type OptionState = "idle" | "correct" | "wrong";

// After a check only the chosen option carries the result, on its border and marker; its text stays neutral.
const OPTION_CARD: Record<OptionState, string> = {
  idle: "",
  correct: "has-data-checked:border-success has-data-checked:bg-card",
  wrong: "has-data-checked:border-destructive has-data-checked:bg-card",
};
const OPTION_MARKER: Record<OptionState, string> = {
  idle: "",
  correct: "data-[state=checked]:border-success data-[state=checked]:bg-card",
  wrong: "data-[state=checked]:border-destructive data-[state=checked]:bg-card",
};
const OPTION_LETTERS = "ABC";

export function WarmupSituation({ practice, disabled }: { practice: WarmupPractice; disabled: boolean }) {
  const id = useId();
  const { question, answer, isChecked, isCorrect, explanation } = practice;
  const checkedState = isCorrect ? "correct" : "wrong";
  return (
    <div className="grid flex-1 gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <LeadMoment id={`${id}-situation`} question={question} />
      {/* Aligned to the top, so the options stay in place when the explanation appears below them. */}
      <div className="flex min-w-0 flex-col gap-4">
        <SituationQuestion key={question.id} id={`${id}-question`} prompt={question.prompt} focusOnMount={practice.index > 0} />
        <RadioGroup
          aria-labelledby={`${id}-question`}
          aria-describedby={`${id}-situation${isChecked ? ` ${id}-feedback` : ""}`}
          aria-invalid={isChecked && !isCorrect}
          className="gap-2.5"
          disabled={disabled || isCorrect}
          value={answer}
          onValueChange={practice.choose}
        >
          {question.options.map((option, index) => {
            const state = isChecked && option.id === answer ? checkedState : "idle";
            return (
              <FieldLabel key={option.id} variant="choice" htmlFor={`${id}-${option.id}`} className={cn("*:data-[slot=field]:min-h-0 *:data-[slot=field]:gap-3 *:data-[slot=field]:px-4 *:data-[slot=field]:py-3", OPTION_CARD[state])}>
                <Field orientation="horizontal">
                  <RadioGroupItem id={`${id}-${option.id}`} value={option.id} className={cn("size-7 items-center justify-center text-xs font-semibold text-muted-foreground disabled:opacity-100", OPTION_MARKER[state])}>
                    <OptionMarker state={state} letter={OPTION_LETTERS[index]} />
                  </RadioGroupItem>
                  <span className="text-sm leading-5 font-normal lg:[@media(min-height:880px)]:text-base">{option.label}</span>
                </Field>
              </FieldLabel>
            );
          })}
        </RadioGroup>
        {isChecked && (
          <Alert role="status" id={`${id}-feedback`} variant={isCorrect ? "success" : "destructive"}>
            {isCorrect ? <Check aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
            <AlertTitle>{isCorrect ? "Resposta certa" : "Essa não é a melhor resposta. Leia a explicação e escolha outra."}</AlertTitle>
            <AlertDescription>{explanation}</AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}

function OptionMarker({ state, letter }: { state: OptionState; letter: string }) {
  if (state === "correct") return <Check aria-hidden="true" className="size-4 text-success" />;
  if (state === "wrong") return <X aria-hidden="true" className="size-4 text-destructive" />;
  return <span aria-hidden="true">{letter}</span>;
}

// Moving to the next situation replaces the pressed button, so the focus goes to the new question.
function SituationQuestion({ id, prompt, focusOnMount }: { id: string; prompt: string; focusOnMount: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focusOnMount) heading.current?.focus(); }, [focusOnMount]);
  return <h3 ref={heading} id={id} tabIndex={-1} className="font-heading text-xl leading-snug font-semibold text-balance outline-none">{prompt}</h3>;
}

function LeadMoment({ id, question }: { id: string; question: WarmupQuestion }) {
  const avatar = getProfileAvatar(pick(PROFILE_AVATARS, stableHash(question.sameLeadAs ?? question.id)).id);
  return (
    <div id={id} className="flex min-w-0 flex-col justify-center gap-5 rounded-lg bg-muted/50 p-6">
      {question.leadQuote && (
        <div className="flex flex-col gap-1.5">
          <p className="pl-13 text-xs font-medium text-muted-foreground">O lead diz:</p>
          <Message className="items-center gap-3">
            <MessageAvatar className="self-center"><Avatar size="lg"><AvatarImage src={avatar?.src} alt="" /></Avatar></MessageAvatar>
            <Bubble size="lg" variant="outline" className="*:data-[slot=bubble-content]:bg-card *:data-[slot=bubble-content]:text-base"><BubbleContent>{question.leadQuote}</BubbleContent></Bubble>
          </Message>
        </div>
      )}
      <p className="text-sm leading-6 text-pretty lg:[@media(min-height:880px)]:text-base">{question.situation}</p>
    </div>
  );
}
