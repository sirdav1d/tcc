"use client";

import { useId, type ChangeEvent } from "react";
import Link from "next/link";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { Button } from "@/components/ui/button";
import { CaseBriefing } from "@/components/simulation/level-zero/case-briefing";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { LEVEL_ZERO_LEAD_FIELDS } from "@/constants/level-zero";
import {
  MAX_CRM_FIELD_LENGTH,
  MIN_LEARNING_CRM_FIELD_LENGTH,
} from "@/constants/game";
import {
  COMPANY_CONTEXT_EDIT_LABEL,
  COMPANY_CONTEXT_PATH,
} from "@/constants/tenant-config";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { LevelZeroLeadDraft } from "@/types/level-zero";

export function FoundationCrm({ progress }: { progress: LevelZeroProgress }) {
  const id = useId();
  if (!progress.crmExample)
    return <FoundationCaseState examples={progress.examples} />;
  return (
    <div className="grid min-h-0 min-w-0 flex-1 gap-5 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]">
      <section
          aria-labelledby={`${id}-briefing`}
          className="flex min-w-0 flex-col gap-3 rounded-lg bg-muted/50 p-5 lg:p-[clamp(16px,calc(6svh-28px),32px)]"
        >
          <h2
            tabIndex={-1}
            className="font-heading text-lg font-semibold"
            id={`${id}-briefing`}
          >
            Briefing do caso
          </h2>
          {progress.briefing && <CaseBriefing briefing={progress.briefing} id={id} variant="page" />}
        </section>
        <FieldGroup className="grid min-h-0 min-w-0 gap-3 sm:grid-cols-6 lg:grid-rows-[auto_minmax(0,0.8fr)_minmax(0,1.2fr)]">
          {LEVEL_ZERO_LEAD_FIELDS.map(({ field, label }) => (
            <FoundationCrmField key={field} field={field} label={label} id={id} progress={progress} />
          ))}
        </FieldGroup>
    </div>
  );
}

function FoundationCrmField({ field, label, id, progress }: { field: keyof LevelZeroLeadDraft; label: string; id: string; progress: LevelZeroProgress }) {
  const short = ["company", "contactName", "budget"].includes(field);
  const detailed = ["pain", "nextStep"].includes(field);
  const control = {
    variant: "subtle" as const,
    id: `${id}-${field}`,
    name: field,
    "aria-describedby": `${id}-brief-${field}`,
    maxLength: MAX_CRM_FIELD_LENGTH,
    minLength: MIN_LEARNING_CRM_FIELD_LENGTH,
    required: true,
    value: progress.leadDraft[field],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => progress.updateLeadDraft(field, event.target.value),
  };
  const controlClassName = "lg:text-[clamp(13px,calc(2svh-2px),16px)]";
  return <Field className={cn("min-h-0 min-w-0 gap-1.5", short ? "sm:col-span-2" : "sm:col-span-3")}>
    <FieldLabel htmlFor={control.id}>{label}</FieldLabel>
    {short ? <Input {...control} className={controlClassName} /> : <Textarea {...control} rows={detailed ? 4 : 2} className={cn("field-sizing-fixed resize-none lg:h-auto lg:min-h-0 lg:flex-1", detailed ? "h-24" : "h-16", controlClassName)} />}
  </Field>;
}

function FoundationCaseState({
  examples,
}: {
  examples: LevelZeroProgress["examples"];
}) {
  const missingContext = examples.code === "missing-context";
  const title = examples.isLoading
    ? "Preparando seu treino"
    : missingContext
      ? "O contexto da empresa precisa ser configurado"
      : "Não foi possível carregar o caso";
  return (
    <Empty
      variant="conversation"
      role={examples.isLoading ? "status" : "alert"}
    >
      <EmptyHeader>
        <EmptyMedia variant={examples.isLoading ? "icon" : "default"}>
          {examples.isLoading ? (
            <Spinner aria-hidden="true" role="img" />
          ) : (
            <TrainingIllustration
              className="w-48"
              kind={
                missingContext
                  ? "foundationsCompanyContext"
                  : "foundationsCaseError"
              }
              sizes="192px"
            />
          )}
        </EmptyMedia>
        <EmptyTitle>
          <h2 tabIndex={-1}>{title}</h2>
        </EmptyTitle>
        <EmptyDescription>
          {examples.isLoading
            ? "Estamos montando o treinamento com exemplos levando em consideração o contexto da empresa."
            : examples.error}
        </EmptyDescription>
      </EmptyHeader>
      {!examples.isLoading && (
        <EmptyContent>
          {examples.canConfigure && (
            <Button asChild>
              <Link href={COMPANY_CONTEXT_PATH}>
                {COMPANY_CONTEXT_EDIT_LABEL}
              </Link>
            </Button>
          )}
          <Button onClick={examples.prepare} variant="outline">
            Tentar novamente
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
