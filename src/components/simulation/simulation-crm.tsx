"use client";

import { useId } from "react";
import { CircleCheck, ClipboardList, CloudUpload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MAX_CRM_FIELD_LENGTH } from "@/constants/game";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import type { CrmState } from "@/types/domain";

type CrmModel = {
  crm: CrmState;
  pending: boolean; error: string | null; conflicts: Array<keyof CrmState>; saving: boolean;
  disabled: boolean; onRetry: () => void;
  onResolveConflict: (field: keyof CrmState, choice: "local" | "server") => void;
  onFieldBlur: (field: keyof CrmState, value: string) => void;
  onFieldChange: (field: keyof CrmState, value: string) => void;
};

export function SimulationCrm({ model }: { model: CrmModel }) {
  const id = useId();
  return <Card variant="lesson" className="min-w-0 [--card-spacing:20px]" aria-label="CRM simulado">
    <CardHeader><CardTitle><h3 className="flex items-center gap-2 text-lg"><ClipboardList aria-hidden="true" className="size-4" />CRM simulado</h3></CardTitle><CardDescription className="text-xs leading-5">Registre apenas as informações confirmadas na conversa.</CardDescription></CardHeader>
    <SimulationScrollContent label="Campos do CRM" className="gap-3">
      <FieldGroup className="grid grid-cols-2 gap-x-3 gap-y-2.5">{Object.entries(model.crm).map(([key, value]) => <CrmField key={key} field={key as keyof CrmState} value={value} model={model} id={id} />)}</FieldGroup>
      {model.conflicts.map((field) => <Alert key={field} id={`${id}-conflict-${field}`}><AlertTitle>Há outra versão de {getCrmFieldLabel(field)}</AlertTitle><AlertDescription><p>Escolha qual valor manter antes de continuar.</p><div role="group" aria-label={`Resolver ${getCrmFieldLabel(field)}`} className="flex flex-col gap-2"><Button className="h-auto min-h-11 whitespace-normal" size="sm" variant="outline" disabled={model.saving} onClick={() => model.onResolveConflict(field, "local")}>Manter meu valor de {getCrmFieldLabel(field)}</Button><Button className="h-auto min-h-11 whitespace-normal" size="sm" variant="outline" disabled={model.saving} onClick={() => model.onResolveConflict(field, "server")}>Usar valor salvo de {getCrmFieldLabel(field)}</Button></div></AlertDescription></Alert>)}
      {model.error && !model.disabled && <Button variant="outline" size="sm" onClick={model.onRetry}>Tentar salvar CRM novamente</Button>}
    </SimulationScrollContent>
    <CardFooter className="border-0"><div className="flex items-start gap-2 text-xs text-muted-foreground" role={model.error ? "alert" : "status"}>{model.pending ? <CloudUpload aria-hidden="true" className="size-4 shrink-0" /> : <CircleCheck aria-hidden="true" className="size-4 shrink-0" />}<span>{model.error ?? (model.pending ? model.disabled ? "Tentativa encerrada. Seu rascunho será preservado ao continuar." : "CRM aguardando confirmação." : "CRM salvo.")}</span></div></CardFooter>
  </Card>;
}

function CrmField({ field, value, model, id }: { field: keyof CrmState; value: string; model: CrmModel; id: string }) {
  const conflicting = model.conflicts.includes(field);
  const props = { id: `${id}-${field}`, name: field, value, disabled: model.disabled, maxLength: MAX_CRM_FIELD_LENGTH, "aria-invalid": conflicting, "aria-describedby": conflicting ? `${id}-conflict-${field}` : undefined,
    onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => model.onFieldBlur(field, event.target.value), onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => model.onFieldChange(field, event.target.value) };
  return <Field className={["company", "contactName", "budget", "timing"].includes(field) ? "min-w-0 gap-1" : "col-span-2 min-w-0 gap-1"} data-invalid={conflicting}><FieldLabel className="text-xs" htmlFor={props.id}>{getCrmFieldLabel(field)}</FieldLabel>{field === "notes" ? <Textarea variant="subtle" {...props} rows={1} /> : <Input variant="subtle" {...props} type={field === "scheduledAt" ? "datetime-local" : "text"} />}</Field>;
}
