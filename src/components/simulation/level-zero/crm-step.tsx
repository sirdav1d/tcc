"use client";

import { ArrowLeft, ArrowRight, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
      <DialogHeader>
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-primary/10 text-muted-foreground"><ClipboardList className="size-5" /></div>
        <DialogTitle>CRM é memória da conversa</DialogTitle>
        <DialogDescription>O CRM transforma uma boa conversa em passagem de bastão clara.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 rounded-lg border bg-background p-4">
        <p className="text-sm font-semibold">Por que preencher o CRM?</p>
        <p className="text-sm leading-6 text-muted-foreground">Durante as simulações, você vai conversar com leads virtuais e registrar sinais importantes ao mesmo tempo. Esse registro mostra se existe fit, qual dor foi confirmada e qual próximo passo faz sentido.</p>
        <p className="text-sm leading-6 text-muted-foreground">Pense no CRM como cuidado com o próximo profissional do time. Quanto mais claro for o registro, melhor será a continuidade da venda.</p>
      </div>
      <StepActions back={() => progress.setStep("discCards")} next={() => progress.setStep("leadForm")} nextLabel="Ver formulário de lead" />
    </>
  );
}

function LeadForm({ progress }: { progress: LevelZeroProgress }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Cadastro simples de lead</DialogTitle>
        <DialogDescription>Este é o tipo de informação que você vai preencher enquanto conversa.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 rounded-lg border bg-background p-4 sm:grid-cols-2">
        <LeadInput field="company" label="Empresa" placeholder="Nome da empresa" progress={progress} />
        <LeadInput field="contactName" label="Nome do lead" placeholder="Pessoa de contato" progress={progress} />
        <LeadInput field="role" label="Cargo ou função" placeholder="Ex.: Gerente comercial" progress={progress} />
        <LeadInput field="pain" label="Dor principal" placeholder="Problema confirmado" progress={progress} />
        <LeadInput field="nextStep" label="Próximo passo combinado" placeholder="Ex.: reunião com closer na terça-feira" progress={progress} wide />
        <p className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm leading-6 text-muted-foreground sm:col-span-2">No treinamento, preencher o CRM faz parte da avaliação. A conversa só vira aprendizado quando você registra evidências, não apenas impressões.</p>
      </div>
      <StepActions back={() => progress.setStep("crmIntro")} next={() => progress.setStep("methodologyIntro")} nextLabel="Continuar para metodologia" />
    </>
  );
}

function LeadInput({
  field,
  label,
  placeholder,
  progress,
  wide,
}: {
  field: keyof LevelZeroProgress["leadDraft"];
  label: string;
  placeholder: string;
  progress: LevelZeroProgress;
  wide?: boolean;
}) {
  return (
    <label className={`grid gap-2 text-sm font-medium ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      <input
        className="h-10 rounded-md border bg-card px-3 text-sm outline-none ring-ring/40 focus:ring-2"
        onChange={(event) => progress.updateLeadDraft(field, event.target.value)}
        placeholder={placeholder}
        value={progress.leadDraft[field]}
      />
    </label>
  );
}

function StepActions({ back, next, nextLabel }: { back: () => void; next: () => void; nextLabel: string }) {
  return <footer className="flex justify-end gap-2"><Button onClick={back} type="button" variant="outline"><ArrowLeft className="size-4" />Voltar</Button><Button onClick={next} type="button">{nextLabel}<ArrowRight className="size-4" /></Button></footer>;
}
