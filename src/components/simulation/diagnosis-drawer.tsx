"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CircleAlert, LoaderCircle, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { WRITTEN_DIAGNOSIS_MAX_CHARACTERS } from "@/constants/pedagogy";
import { diagnosisDraftKey, leadFirstName } from "@/helpers/game/level-two-progress";
import type { AttemptDiagnosis } from "@/types/simulation";

type DiagnosisDrawerProps = {
  attemptId: string;
  // null once the lead has left: there is no conversation to go back to.
  onClose: (() => void) | null;
  leadName: string | null | undefined;
  diagnosis: Pick<AttemptDiagnosis, "submissionsLeft" | "notice" | "draft">;
  pending: boolean;
  onSubmit: (text: string) => void;
  // Level 5 writes a report here. The defaults are the texts of Level 2.
  noun?: string;
  title?: string;
  hint?: string;
  // Why the text cannot be sent yet.
  blocked?: string | null;
};

// Rises inside the chat, in the place of the message field, so the conversation above stays readable while the player writes. The chat
// animates the height, and the form is cut at the bottom while there is no room for it.
export function DiagnosisDrawer({ attemptId, onClose, leadName, diagnosis, pending, onSubmit, noun = "diagnóstico", title, hint, blocked = null }: DiagnosisDrawerProps) {
  const draftKey = diagnosisDraftKey(attemptId);
  const [text, setText] = useState(() => readDraft(draftKey) ?? diagnosis.draft ?? "");
  const titleId = useId();
  const hintId = useId();
  const blockedId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  // The drawer opens on its own, maybe while the player types the next message: the text must not land in the diagnosis.
  useEffect(() => drawerRef.current?.focus({ preventScroll: true }), []);
  // Sending disables what had the focus, and a refused text comes back to be written again.
  useEffect(() => {
    if (!pending && document.activeElement === document.body) drawerRef.current?.focus({ preventScroll: true });
  }, [pending]);
  const firstName = leadFirstName(leadName) ?? "o lead";
  const trimmed = text.trim();
  const ready = trimmed !== "" && !pending && !blocked;
  function changeText(value: string) {
    setText(value);
    writeDraft(draftKey, value);
  }
  return (
    <section
      ref={drawerRef}
      aria-labelledby={titleId}
      tabIndex={-1}
      className="-mx-4 -mb-4 flex min-h-0 flex-1 flex-col rounded-t-2xl pb-4 border-t bg-popover text-popover-foreground shadow-[0_-12px_32px_-20px_rgb(0_0_0/0.35)] outline-none"
    >
      <form
        className="flex min-h-0 flex-col gap-3 overflow-hidden px-4 transition-[opacity,translate] duration-300 ease-(--ease-standard) *:shrink-0 starting:translate-y-5 starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-y-0"
        onSubmit={(event) => { event.preventDefault(); if (ready) onSubmit(trimmed); }}
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/25" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 id={titleId} className="font-heading text-base font-semibold">{title ?? `Do que ${firstName} precisa e por quê?`}</h3>
            <p id={hintId} className="text-sm text-muted-foreground">{hint ?? `Cite pelo menos duas coisas que ${firstName} contou na conversa.`}</p>
          </div>
          {onClose && (
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Fechar o ${noun}`} onClick={onClose}>
              <X />
            </Button>
          )}
        </div>
        {diagnosis.notice && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{diagnosis.notice}</AlertDescription>
          </Alert>
        )}
        <Textarea
          aria-label={`Seu ${noun}`}
          aria-describedby={blocked ? `${hintId} ${blockedId}` : hintId}
          rows={3}
          className="max-h-40 resize-none overflow-y-auto"
          maxLength={WRITTEN_DIAGNOSIS_MAX_CHARACTERS}
          disabled={pending}
          value={text}
          onChange={(event) => changeText(event.target.value)}
        />
        {blocked && <p id={blockedId} className="text-sm">{blocked}</p>}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5 text-xs text-muted-foreground">
            <p role="note">{submissionsText(diagnosis.submissionsLeft, noun)}</p>
            <p>{text.length} de {WRITTEN_DIAGNOSIS_MAX_CHARACTERS} caracteres</p>
          </div>
          <Button type="submit" disabled={!ready}>
            {pending && <LoaderCircle aria-hidden="true" data-icon="inline-start" className="animate-spin motion-reduce:animate-none" />}
            Enviar {noun}
          </Button>
        </div>
      </form>
    </section>
  );
}

function submissionsText(left: number, noun: string) {
  return left > 1 ? `Você pode enviar o ${noun} ${left} vezes.` : `Só resta um envio. Se este ${noun} não passar, a partida termina.`;
}

// The browser keeps the draft only for this tab; it survives a reload but never reaches another attempt.
function readDraft(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeDraft(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Without storage the text still lives in the drawer until it closes.
  }
}
