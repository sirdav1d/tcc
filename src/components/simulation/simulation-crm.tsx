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
import { HANDOFF_FIELDS } from "@/helpers/game/handoff";
import { cn } from "@/lib/utils";
import type { CrmState } from "@/types/domain";
import type { CrmFieldId } from "@/types/pedagogy";

type CrmModel = {
  crm: CrmState;
  pending: boolean; error: string | null; conflicts: Array<keyof CrmState>; saving: boolean;
  // Why the fields cannot change now; null while they can.
  locked: string | null; onRetry: () => void;
  onResolveConflict: (field: keyof CrmState, choice: "local" | "server") => void;
  onFieldBlur: (field: keyof CrmState, value: string) => void;
  onFieldChange: (field: keyof CrmState, value: string) => void;
};

const labelOf = (field: keyof CrmState) => getCrmFieldLabel(field, 5);
const LONG_FIELDS: ReadonlySet<CrmFieldId> = new Set<CrmFieldId>(["pain", "notes"]);

export function SimulationCrm({ model }: { model: CrmModel }) {
  const id = useId();
  return <Card variant="lesson" className="h-auto min-w-0 lg:min-h-[calc(var(--simulation-panel-height)-4rem)] [--card-spacing:20px]" aria-label="CRM simulado">
    <CardHeader><CardTitle><h3 className="flex items-center gap-2 text-lg"><ClipboardList aria-hidden="true" className="size-4" />CRM simulado</h3></CardTitle><CardDescription className="text-xs leading-5">Registre apenas as informações confirmadas na conversa.</CardDescription></CardHeader>
    <SimulationScrollContent label="Campos do CRM" className="gap-3">
      <FieldGroup className="grid grid-cols-2 gap-x-3 gap-y-2.5">{HANDOFF_FIELDS.map((field) => <CrmField key={field} field={field} value={model.crm[field]} model={model} id={id} />)}</FieldGroup>
      {model.conflicts.map((field) => <Alert key={field} id={`${id}-conflict-${field}`}><AlertTitle>Há outra versão de {labelOf(field)}</AlertTitle><AlertDescription><p>Escolha qual valor manter antes de continuar.</p><div role="group" aria-label={`Resolver ${labelOf(field)}`} className="flex flex-col gap-2"><Button className="h-auto min-h-11 whitespace-normal" size="sm" variant="outline" disabled={model.saving} onClick={() => model.onResolveConflict(field, "local")}>Manter meu valor de {labelOf(field)}</Button><Button className="h-auto min-h-11 whitespace-normal" size="sm" variant="outline" disabled={model.saving} onClick={() => model.onResolveConflict(field, "server")}>Usar valor salvo de {labelOf(field)}</Button></div></AlertDescription></Alert>)}
      {model.error && !model.locked && <Button variant="outline" size="sm" onClick={model.onRetry}>Tentar salvar CRM novamente</Button>}
    </SimulationScrollContent>
    <CardFooter className="border-0"><div className="flex items-start gap-2 text-xs text-muted-foreground" role={model.error ? "alert" : "status"}>{model.pending ? <CloudUpload aria-hidden="true" className="size-4 shrink-0" /> : <CircleCheck aria-hidden="true" className="size-4 shrink-0" />}<span>{model.error ?? model.locked ?? (model.pending ? "CRM aguardando confirmação." : "CRM salvo.")}</span></div></CardFooter>
  </Card>;
}

function CrmField({ field, value, model, id }: { field: CrmFieldId; value: string; model: CrmModel; id: string }) {
  const conflicting = model.conflicts.includes(field);
  const long = LONG_FIELDS.has(field);
  const props = { id: `${id}-${field}`, name: field, value, disabled: model.locked !== null, maxLength: MAX_CRM_FIELD_LENGTH, "aria-invalid": conflicting, "aria-describedby": conflicting ? `${id}-conflict-${field}` : undefined,
    onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => model.onFieldBlur(field, event.target.value), onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => model.onFieldChange(field, event.target.value) };
  return <Field className={cn("min-w-0 gap-1", long && "col-span-2")} data-invalid={conflicting}><FieldLabel className="text-xs" htmlFor={props.id}>{labelOf(field)}</FieldLabel>{long ? <Textarea variant="subtle" {...props} rows={2} /> : <Input variant="subtle" {...props} type="text" />}</Field>;
}
