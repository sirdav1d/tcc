import type { CrmState, GameLevelId } from "@/types/domain";
import type { CrmFieldId } from "@/types/pedagogy";

const CRM_FIELD_LABELS = {
  company: "Empresa",
  contactName: "Contato",
  authority: "Autoridade",
  pain: "Dor",
  budget: "Orçamento",
  timing: "Prazo",
  nextStep: "Próximo passo",
  scheduledAt: "Agenda com closer",
  notes: "Notas",
} as const satisfies Record<keyof CrmState, string>;

// Level five asks for these six and checks them: each label says what the server looks for.
const HANDOFF_FIELD_LABELS: Readonly<Record<CrmFieldId, string>> = {
  contactName: "Contato", budget: "Orçamento", authority: "Quem decide", pain: "Problema", timing: "Prazo", notes: "Objeção e condição combinada",
};

export function getCrmFieldLabel(field: string, levelId?: GameLevelId) {
  return (levelId === 5 ? HANDOFF_FIELD_LABELS[field as CrmFieldId] : undefined) ?? CRM_FIELD_LABELS[field as keyof CrmState] ?? field;
}
