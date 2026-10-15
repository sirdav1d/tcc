import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import type { TenantConfig } from "@/types/domain";
import type { SessionPayload, TenantConfigRow } from "@/types/persistence";
export function mapTenantConfig(row: TenantConfigRow): TenantConfig {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    salesFramework: SALES_FRAMEWORK,
    idealCustomerProfile: row.ideal_customer_profile,
    productPainPoints: stringArray(row.product_pain_points),
    commonObjections: stringArray(row.common_objections),
    averageTicket: Number(row.average_ticket),
    market: row.market,
    decisionCriteria: stringArray(row.decision_criteria),
    updatedAt: row.updated_at,
  };
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function serializeSessionPayload(session: SessionPayload) {
  return {
    phase: session.phase,
    patience_current: session.currentPatience,
    status: session.status,
    crm_state: session.crmState,
    attempt_seed: session.attemptSeed,
    persona_context: session.personaContext,
    completed_at: session.completedAt,
  };
}

