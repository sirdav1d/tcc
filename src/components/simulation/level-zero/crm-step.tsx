"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ClipboardList, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MAX_CRM_FIELD_LENGTH, MIN_LEARNING_CRM_FIELD_LENGTH } from "@/constants/game";
import { LEVEL_ZERO_LEAD_FIELDS } from "@/constants/level-zero";
import { isLevelZeroCrmValueValid } from "@/helpers/game/level-zero";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";

export function CrmStep({ progress }: { progress: LevelZeroProgress }) {
  return progress.step === "crmIntro" ? (
    <CrmIntro progress={progress} />
  ) : (
    <LeadForm progress={progress} />
  );
}

function CrmIntro({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <CrmHeader title="O que é CRM?" />
      <div className="space-y-4 text-sm leading-6 text-muted-foreground">
        <DialogDescription className="leading-6"><strong>CRM</strong> é o sistema que organiza os <strong>contatos e o histórico das conversas</strong> com clientes. Nele, você registra <strong>com quem falou</strong>, <strong>qual problema encontrou</strong> e <strong>o que foi combinado</strong>.</DialogDescription>
        <p>Esse registro ajuda você e quem continuar o atendimento a <strong>retomar a conversa sem começar do zero</strong>.</p>
        <p>Na próxima etapa, leia o caso e preencha o formulário de treino com <strong>o que foi informado</strong>. Se faltar algum dado, registre <strong>o que ainda precisa confirmar</strong>.</p>
      </div>
      <StepActions back={() => progress.setStep("discCards")} next={() => progress.setStep("leadForm")} nextLabel="Ver formulário de lead" />
    </>
  );
}

function LeadForm({ progress }: { progress: LevelZeroProgress }) {
  const [position, setPosition] = useState(() => {
    const firstPending = LEVEL_ZERO_LEAD_FIELDS.findIndex(({ field }) => !isLevelZeroCrmValueValid(progress.leadDraft[field]));
    return { index: firstPending < 0 ? LEVEL_ZERO_LEAD_FIELDS.length : firstPending, editing: false };
  });
  const reviewIndex = LEVEL_ZERO_LEAD_FIELDS.length;

  function goBack() {
    if (position.editing) return setPosition({ index: reviewIndex, editing: false });
    if (position.index === 0) return progress.setStep("crmIntro");
    setPosition({ index: position.index - 1, editing: false });
  }

  if (position.index === reviewIndex) {
    return <CrmReview progress={progress} onBack={goBack} onEdit={(index) => setPosition({ index, editing: true })} />;
  }

  return (
    <LeadQuestion
      key={position.index}
      progress={progress}
      position={position}
      onBack={goBack}
      onNext={() => setPosition({ index: position.editing ? reviewIndex : position.index + 1, editing: false })}
    />
  );
}

function CrmHeader({ title, position }: { title: ReactNode; position?: number }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    const dialog = headingRef.current?.closest<HTMLElement>("[role='dialog']");
    if (dialog) dialog.scrollTop = 0;
  }, []);
  return (
    <DialogHeader>
      <div className="flex items-center justify-between pr-8">
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-primary"><ClipboardList className="size-5" /></div>
        {position !== undefined ? <span className="text-xs text-muted-foreground">{position + 1} de {LEVEL_ZERO_LEAD_FIELDS.length}</span> : null}
      </div>
      <DialogTitle ref={headingRef} tabIndex={-1}>{title}</DialogTitle>
    </DialogHeader>
  );
}

function LeadQuestion({ progress, position, onBack, onNext }: {
  progress: LevelZeroProgress;
  position: { index: number; editing: boolean };
  onBack: () => void;
  onNext: () => void;
}) {
  const field = LEVEL_ZERO_LEAD_FIELDS[position.index];
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const valid = isLevelZeroCrmValueValid(progress.leadDraft[field.field]);
  const lastQuestion = position.editing || position.index === LEVEL_ZERO_LEAD_FIELDS.length - 1;
  return (
    <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (valid) onNext(); }}>
      <CrmHeader title={<label htmlFor={inputId}>{field.question}</label>} position={position.index} />
      <blockquote className="border-l-2 border-primary/20 pl-4" data-testid="crm-case-excerpt">
        <DialogDescription className="leading-6 text-foreground">{progress.crmExcerpts?.[field.field]}</DialogDescription>
      </blockquote>
      <div className="grid gap-2">
        <Textarea
          aria-describedby={field.hint ? hintId : undefined}
          className="max-h-36"
          id={inputId}
          maxLength={MAX_CRM_FIELD_LENGTH}
          minLength={MIN_LEARNING_CRM_FIELD_LENGTH}
          name={field.field}
          onChange={(event) => progress.updateLeadDraft(field.field, event.target.value)}
          placeholder="Escreva seu registro"
          required
          rows={2}
          value={progress.leadDraft[field.field]}
        />
        {field.hint ? <p className="text-sm text-muted-foreground" id={hintId}>{field.hint}</p> : null}
      </div>
      <footer className="flex justify-end gap-2">
        <Button onClick={onBack} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button>
        <Button disabled={!valid} type="submit">{lastQuestion ? "Revisar registro" : "Próximo"}<ArrowRight className="size-4" /></Button>
      </footer>
    </form>
  );
}

function CrmReview({ progress, onBack, onEdit }: {
  progress: LevelZeroProgress;
  onBack: () => void;
  onEdit: (index: number) => void;
}) {
  return (
    <>
      <CrmHeader title="Revise seu registro" />
      <DialogDescription className="sr-only">Suas anotações do exercício de CRM. Use Editar para ajustar uma resposta.</DialogDescription>
      <dl className="divide-y" data-testid="crm-review">
        {LEVEL_ZERO_LEAD_FIELDS.map(({ field, label }, index) => (
          <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 py-2 first:pt-0" key={field}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="col-start-1 row-start-2 whitespace-pre-wrap wrap-anywhere text-sm">{progress.leadDraft[field].trim() || "Pendente"}</dd>
            <dd className="col-start-2 row-span-2 row-start-1 self-center">
              <Button aria-label={`Editar ${label}`} onClick={() => onEdit(index)} size="icon-sm" type="button" variant="ghost"><Pencil className="size-4" /></Button>
            </dd>
          </div>
        ))}
      </dl>
      <footer className="flex justify-end gap-2">
        <Button onClick={onBack} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button>
        <Button disabled={!progress.crmComplete} onClick={() => progress.setStep("methodologyIntro")} type="button">Continuar para metodologia<ArrowRight className="size-4" /></Button>
      </footer>
    </>
  );
}

function StepActions({ back, next, nextLabel }: { back: () => void; next: () => void; nextLabel: string }) {
  return <footer className="flex justify-end gap-2"><Button onClick={back} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button><Button onClick={next} type="button">{nextLabel}<ArrowRight className="size-4" /></Button></footer>;
}
