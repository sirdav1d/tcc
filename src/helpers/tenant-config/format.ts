const tenantConfigFieldLabels: Record<string, string> = {
  salesFramework: "Framework de vendas",
  idealCustomerProfile: "ICP",
  productPainPoints: "Dores do produto",
  commonObjections: "Objeções comuns",
  averageTicket: "Ticket médio",
  market: "Mercado",
  decisionCriteria: "Critérios de decisão",
};

export function splitTenantConfigLines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function formatTenantConfigError(data: unknown) {
  if (isRecord(data) && isRecord(data.issues) && isRecord(data.issues.fieldErrors)) {
    const fields = Object.keys(data.issues.fieldErrors)
      .map((field) => tenantConfigFieldLabels[field] ?? field)
      .join(", ");

    if (fields) return `Revise: ${fields}`;
  }

  return isRecord(data) && typeof data.error === "string"
    ? data.error
    : "Falha ao salvar";
}

export function getTenantConfigExtractionStatus(mode: "demo" | "persisted" | "preview") {
  if (mode === "preview") return "Configuração extraída para revisão";

  return mode === "demo"
    ? "Configuração extraída em modo demo"
    : "Configuração extraída e salva no tenant";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
