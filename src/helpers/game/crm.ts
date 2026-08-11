import type { CrmState, GameLevelId } from "@/types/domain";

export const CRM_FIELD_LABELS = {
  company: "Empresa",
  contactName: "Contato",
  authority: "Autoridade",
  pain: "Dor",
  budget: "Budget",
  timing: "Timing",
  nextStep: "Próximo passo",
  scheduledAt: "Agenda com closer",
  notes: "Notas",
} as const satisfies Record<keyof CrmState, string>;

const CRM_BASE_REQUIRED_FIELDS = [
  "pain",
  "authority",
  "timing",
  "nextStep",
] as const satisfies Array<keyof CrmState>;

const CRM_LEVEL_5_REQUIRED_FIELDS = [
  ...CRM_BASE_REQUIRED_FIELDS,
  "scheduledAt",
] as const satisfies Array<keyof CrmState>;

export function getCrmFieldLabel(field: string) {
  return CRM_FIELD_LABELS[field as keyof CrmState] ?? field;
}

export function getRequiredCrmFields(levelId?: GameLevelId) {
  return levelId === 5 ? CRM_LEVEL_5_REQUIRED_FIELDS : CRM_BASE_REQUIRED_FIELDS;
}

function getMissingRequiredCrmFields(
  crmState?: Partial<CrmState>,
  levelId?: GameLevelId
) {
  return getRequiredCrmFields(levelId).filter((field) => !crmState?.[field]?.trim());
}

export function getCrmCompletenessPenalty(
  crmState?: Partial<CrmState>,
  levelId?: GameLevelId
) {
  if (!crmState) {
    return getRequiredCrmFields(levelId).length * 5;
  }

  return getMissingRequiredCrmFields(crmState, levelId).length * 5;
}
