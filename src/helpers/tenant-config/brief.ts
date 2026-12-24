import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { formatIcpCriteria } from "@/helpers/tenant-config/icp";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";
import type { TenantConfig } from "@/types/domain";
import type { TenantConfigDraft } from "@/types/tenant-config";

export function createTenantConfigDraft(config: TenantConfig): TenantConfigDraft {
  if (!config.idealCustomerProfile.trim() || config.idealCustomerProfile.toLowerCase().includes("complete o onboarding")) {
    return { ...EMPTY_TENANT_CONFIG_DRAFT };
  }
  return {
    market: config.market || null,
    idealCustomerProfile: config.idealCustomerProfile || null,
    productPainPoints: config.productPainPoints.length ? config.productPainPoints : null,
    commonObjections: config.commonObjections.length ? config.commonObjections : null,
    averageTicket: config.averageTicket,
    decisionCriteria: config.decisionCriteria.length ? config.decisionCriteria : null,
    icpCriteria: config.icpCriteria,
  };
}

export function toSavableTenantConfig(draft: TenantConfigDraft) {
  if (Object.values(draft).some((value) => value === null)) return null;
  const parsed = tenantConfigPayloadSchema.safeParse({ ...draft, salesFramework: SALES_FRAMEWORK });
  return parsed.success ? parsed.data : null;
}

export function buildTenantConfigBriefing(draft: TenantConfigDraft) {
  const config = toSavableTenantConfig(draft);
  if (!config) return null;

  return [
    `A empresa atua no mercado de ${briefingPhrase(config.market)} e atende ${briefingPhrase(config.idealCustomerProfile)}.`,
    `Sua solução ajuda esses clientes a enfrentar ${briefingList(config.productPainPoints)}. Ao avaliar a compra, eles levam em conta ${briefingList(config.decisionCriteria)}.`,
    `Nas conversas comerciais, também surgem barreiras como ${briefingList(config.commonObjections)}. O valor médio de uma venda é de ${formatTenantConfigValue(config.averageTicket)}.`,
  ];
}

function briefingPhrase(value: string) {
  return value.trim().replace(/[.!?;]+$/, "");
}

export function briefingList(values: string[]) {
  return new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" })
    .format(values.map(briefingPhrase));
}

export function formatTenantConfigValue(value: TenantConfigDraft[keyof TenantConfigDraft]) {
  if (value === null) return "Ainda não informado";
  if (Array.isArray(value)) return value.join("; ");
  if (typeof value === "object") return formatIcpCriteria(value);
  if (typeof value === "number") return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  return value;
}
