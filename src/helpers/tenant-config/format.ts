import { TENANT_CONFIG_FIELD_LABELS } from "@/constants/tenant-config";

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
