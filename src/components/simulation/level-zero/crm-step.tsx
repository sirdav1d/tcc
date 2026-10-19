"use client";

import { useId } from "react";
import Link from "next/link";
import { AiQuotaDetails } from "@/components/ai-usage/quota-details";
import { COMPANY_CONTEXT_EDIT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { ClipboardList } from "lucide-react";
import { StepActions } from "@/components/simulation/level-zero/step-actions";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MAX_CRM_FIELD_LENGTH, MIN_LEARNING_CRM_FIELD_LENGTH } from "@/constants/game";
import { LEVEL_ZERO_LEAD_FIELDS } from "@/constants/level-zero";
import type { LevelZeroProgress } from "@/hooks/use-level-zero-progress";
import type { LevelZeroLeadDraft } from "@/types/level-zero";

export function CrmStep({ progress }: { progress: LevelZeroProgress }) {
  if (progress.step === "crmIntro") return <CrmIntro progress={progress} />;
  return progress.crmExample ? <LeadForm progress={progress} /> : <CrmPreparation progress={progress} />;
}

function CrmPreparation({ progress }: { progress: LevelZeroProgress }) {
  const { error, canConfigure, aiUsage, isLoading, prepare } = progress.examples;
  return <>
    <CrmHeader title="Do briefing ao CRM" />
    <DialogDescription className="sr-only">Caso de treino baseado no contexto da empresa.</DialogDescription>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <p role="status">Carregando o caso e o CRM…</p>}
    {aiUsage && <AiQuotaDetails usage={aiUsage} />}
    {canConfigure && <Link className="text-sm underline" href={COMPANY_CONTEXT_PATH}>{COMPANY_CONTEXT_EDIT_LABEL}</Link>}
    <StepActions onBack={() => progress.setStep("crmIntro")} onNext={prepare} nextLabel={error ? "Tentar novamente" : "Carregando caso…"} disabled={isLoading || !error} />
  </>;
}

function CrmIntro({ progress }: { progress: LevelZeroProgress }) {
  return <>
    <CrmHeader title="O que é CRM?" />
    <div className="space-y-3 text-sm leading-6 text-muted-foreground">
      <DialogDescription className="leading-6"><strong>CRM</strong> organiza os contatos e as conversas com clientes. Registre <strong>quem você atendeu, o problema e o próximo passo</strong> para dar continuidade ao atendimento.</DialogDescription>
      <p>Veja um exemplo preenchido. Os trechos em <strong>negrito</strong> no briefing correspondem aos campos do CRM.</p>
    </div>
    <StepActions onBack={() => progress.setStep("discCards")} onNext={() => progress.setStep("leadForm")} nextLabel="Ver formulário de lead" />
  </>;
}

function LeadForm({ progress }: { progress: LevelZeroProgress }) {
  const id = useId();
  return <>
    <CrmHeader title="Do briefing ao CRM" />
    <DialogDescription className="sr-only">Os trechos em negrito correspondem aos campos editáveis do CRM.</DialogDescription>
    <div className="grid min-w-0 gap-4 md:grid-cols-2">
      <section aria-labelledby={`${id}-briefing`} className="min-w-0 rounded-lg border bg-muted/30 p-3 sm:p-4">
        <h3 className="mb-3 text-sm font-semibold" id={`${id}-briefing`}>Briefing</h3>
        {progress.crmExample && <CrmBriefing example={progress.crmExample} id={id} />}
      </section>
      <section aria-labelledby={`${id}-form`} className="min-w-0">
        <h3 className="mb-3 text-sm font-semibold" id={`${id}-form`}>CRM</h3>
        <div className="grid gap-2">
          {LEVEL_ZERO_LEAD_FIELDS.map(({ field, label }) => <label className="grid gap-1" key={field}>
            <span className="text-xs font-medium">{label}</span>
            <Textarea aria-describedby={`${id}-brief-${field}`} className="min-h-9 resize-none py-1.5" maxLength={MAX_CRM_FIELD_LENGTH} minLength={MIN_LEARNING_CRM_FIELD_LENGTH}
              name={field} onChange={(event) => progress.updateLeadDraft(field, event.target.value)} required rows={1} value={progress.leadDraft[field]} />
          </label>)}
        </div>
      </section>
    </div>
    <StepActions disabled={!progress.crmComplete} onBack={() => progress.setStep("crmIntro")} onNext={() => progress.setStep("methodologyIntro")} nextLabel="Continuar para metodologia" />
  </>;
}

function CrmBriefing({ example, id }: { example: LevelZeroLeadDraft; id: string }) {
  function fact(field: keyof LevelZeroLeadDraft) {
    return <strong data-field={field} id={`${id}-brief-${field}`}>{example[field]}</strong>;
  }
  return <div className="space-y-3 text-sm leading-6 wrap-anywhere" data-testid="crm-briefing">
    <p>{fact("contactName")}, da empresa {fact("company")}.</p>
    <p>{fact("authority")}</p>
    <p>Problema: {fact("pain")}</p>
    <p>Orçamento: {fact("budget")}</p>
    <p>Prazo: {fact("timing")}</p>
    <p>Próximo passo: {fact("nextStep")}</p>
  </div>;
}

function CrmHeader({ title }: { title: string }) {
  return <DialogHeader className="flex-row items-center gap-2 pr-6">
    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-primary/10 text-muted-foreground"><ClipboardList className="size-4" /></div>
    <DialogTitle>{title}</DialogTitle>
  </DialogHeader>;
}
