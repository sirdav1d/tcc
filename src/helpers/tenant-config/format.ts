import { CONDITION_MAX_CHARACTERS, CONDITION_MIN_CHARACTERS, NEGOTIATION_CONDITIONS } from "@/constants/pedagogy";
import { MAX_OFFER_CONDITIONS, TENANT_CONFIG_FIELD_LABELS, TENANT_CONFIG_REVIEW_MESSAGE, TENANT_CONFIG_SUMMARY_FIELDS } from "@/constants/tenant-config";
import { toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import type { TenantConfigDraft } from "@/types/tenant-config";

// The model may say it registered something the summary has no field for, so a change is announced from the draft itself.
export function formatTenantConfigReply({ baseline, baselineDeferredFields = [], draft, deferredFields, reply }: {
  baseline: TenantConfigDraft;
  baselineDeferredFields?: Array<keyof TenantConfigDraft>;
  draft: TenantConfigDraft;
  deferredFields: Array<keyof TenantConfigDraft>;
  reply: string;
}) {
  if (!toSavableTenantConfig(draft)) return reply;
  const skippedNow = deferredFields.includes("offerConditions") && !baselineDeferredFields.includes("offerConditions");
  if (!toSavableTenantConfig(baseline)) {
    // The required fields were completed now: the optional conditions still get a question before the review.
    return draft.offerConditions === null && !skippedNow ? reply : TENANT_CONFIG_REVIEW_MESSAGE;
  }
  if (skippedNow) return TENANT_CONFIG_REVIEW_MESSAGE;
  const changed = TENANT_CONFIG_SUMMARY_FIELDS.filter((field) => JSON.stringify(draft[field]) !== JSON.stringify(baseline[field]));
  if (changed.length === 0) return reply;
  return `O que mudou no resumo: ${changed.map((field) => TENANT_CONFIG_FIELD_LABELS[field]).join("; ")}. ${TENANT_CONFIG_REVIEW_MESSAGE}`;
}

// Keeps the conditions that fit the summary, once each, and tells the manager which ones stayed out.
export function fitOfferConditions(written: string[] | null): { conditions: string[] | null; refusal: string | null } {
  const distinct = [...new Set((written ?? []).map((text) => text.trim()).filter(Boolean))];
  const fitting = distinct.filter((text) => text.length >= CONDITION_MIN_CHARACTERS && text.length <= CONDITION_MAX_CHARACTERS).slice(0, MAX_OFFER_CONDITIONS);
  const kept = new Set(fitting);
  const refused = distinct.filter((text) => !kept.has(text));
  return {
    conditions: fitting.length ? fitting : null,
    refusal: refused.length ? `Ficou fora do resumo: ${refused.map((text) => `“${text}”`).join("; ")}. O resumo guarda até ${MAX_OFFER_CONDITIONS} condições, cada uma com ${CONDITION_MIN_CHARACTERS} a ${CONDITION_MAX_CHARACTERS} caracteres.` : null,
  };
}

// Conditions the negotiation needs before it uses the company's own; the note disappears once there are enough.
export function offerConditionsNote(conditions: string[] | null) {
  const count = conditions?.length ?? 0;
  if (count >= NEGOTIATION_CONDITIONS.min) return null;
  const missing = NEGOTIATION_CONDITIONS.min - count;
  const prefix = conditions === null ? "Opcional. Cadastre pelo menos" : "Cadastre mais";
  return `${prefix} ${missing} para o Nível 3 usar as condições da sua empresa. Até lá, o jogo usa condições fictícias.`;
}

export function formatTenantConfigError(data: unknown) {
  if (isRecord(data) && isRecord(data.issues) && isRecord(data.issues.fieldErrors)) {
    const fields = Object.keys(data.issues.fieldErrors)
      .map((field) => TENANT_CONFIG_FIELD_LABELS[field] ?? "Informações da empresa")
      .join(", ");

    if (fields) return `Revise: ${fields}`;
  }

  return isRecord(data) && typeof data.error === "string"
    ? data.error
    : "Não foi possível salvar. Suas respostas foram mantidas. Tente novamente.";
}

export function getTenantConfigExtractionStatus(mode: "demo" | "persisted" | "preview") {
  if (mode === "preview") return "Informações organizadas, mas ainda não salvas.";

  return mode === "demo"
    ? "Esta é uma demonstração. As informações não foram salvas no banco."
    : "Informações salvas. Elas serão usadas nos próximos treinos.";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
