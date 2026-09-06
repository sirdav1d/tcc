import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { tenantConfigPayloadSchema } from "@/lib/validation/tenant-config";
import type { TenantConfig } from "@/types/domain";
import type { TenantConfigDraft } from "@/types/tenant-config";

export function createTenantConfigDraft(config: TenantConfig): TenantConfigDraft {
  if (config.idealCustomerProfile.toLowerCase().includes("complete o onboarding")) {
    return { ...EMPTY_TENANT_CONFIG_DRAFT };
  }
  return {
    market: config.market || null,
    idealCustomerProfile: config.idealCustomerProfile || null,
    productPainPoints: config.productPainPoints.length ? config.productPainPoints : null,
    commonObjections: config.commonObjections.length ? config.commonObjections : null,
    averageTicket: config.averageTicket,
    decisionCriteria: config.decisionCriteria.length ? config.decisionCriteria : null,
  };
}

export function toSavableTenantConfig(draft: TenantConfigDraft) {
  if (Object.values(draft).some((value) => value === null)) return null;
  const parsed = tenantConfigPayloadSchema.safeParse({ ...draft, salesFramework: SALES_FRAMEWORK });
  return parsed.success ? parsed.data : null;
}

export function formatTenantConfigValue(value: TenantConfigDraft[keyof TenantConfigDraft]) {
  if (value === null) return "Ainda não informado";
  if (Array.isArray(value)) return value.join("; ");
  if (typeof value === "number") return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  return value;
}

