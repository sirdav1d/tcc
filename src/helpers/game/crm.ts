import type { CrmState, GameLevelId, GamePhase } from "@/types/domain";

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

export const CRM_BASE_REQUIRED_FIELDS = [
  "pain",
  "authority",
  "timing",
  "nextStep",
] as const satisfies Array<keyof CrmState>;

export const CRM_LEVEL_5_REQUIRED_FIELDS = [
  ...CRM_BASE_REQUIRED_FIELDS,
  "scheduledAt",
] as const satisfies Array<keyof CrmState>;

export type CrmFieldTelemetryDescriptor = {
  field: keyof CrmState;
  label: string;
  completed: boolean;
  required: boolean;
  valueLength: number;
};

export function getCrmFieldLabel(field: string) {
  return CRM_FIELD_LABELS[field as keyof CrmState] ?? field;
}

export function getRequiredCrmFields(levelId?: GameLevelId) {
  return levelId === 5 ? CRM_LEVEL_5_REQUIRED_FIELDS : CRM_BASE_REQUIRED_FIELDS;
}

export function getMissingRequiredCrmFields(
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

export function buildCrmFieldTelemetryDescriptors(input: {
  levelId: GameLevelId;
  phase: GamePhase;
  crmState?: Partial<CrmState>;
}) {
  if (input.levelId < 4 || !input.crmState) {
    return [];
  }

  return Object.keys(CRM_FIELD_LABELS).map((field) => {
    const key = field as keyof CrmState;
    const value = input.crmState?.[key]?.trim() ?? "";

    return {
      field: key,
      label: CRM_FIELD_LABELS[key],
      completed: value.length > 0,
      required: (getRequiredCrmFields(input.levelId) as readonly string[]).includes(key),
      valueLength: value.length,
    } satisfies CrmFieldTelemetryDescriptor;
  });
}
