import type { TenantConfig } from "@/types/domain";

const tenantConfigAuditLabels: Array<[keyof TenantConfig, string]> = [
  ["salesFramework", "Framework de vendas"],
  ["idealCustomerProfile", "ICP"],
  ["productPainPoints", "Dores do produto"],
  ["commonObjections", "Objeções comuns"],
  ["averageTicket", "Ticket médio"],
  ["market", "Mercado"],
  ["decisionCriteria", "Critérios de decisão"],
];

export function summarizeTenantConfigAuditFields(
  previousValue: unknown,
  nextValue: unknown
) {
  const previous = isRecord(previousValue) ? previousValue : {};
  const next = isRecord(nextValue) ? nextValue : {};
  const changed = tenantConfigAuditLabels
    .filter(([key]) => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
    .map(([, label]) => label);

  return changed.length > 0 ? changed : ["Sem alteração material"];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
