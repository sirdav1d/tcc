import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { icpCriteriaSchema, offerConditionsSchema } from "@/lib/validation/tenant-config";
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
    icpCriteria: icpCriteriaSchema.safeParse(row.icp_criteria).data ?? null,
    offerConditions: offerConditionsSchema.safeParse(row.offer_conditions).data ?? [],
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
    status: session.status,
    crm_state: session.crmState,
    attempt_seed: session.attemptSeed,
    persona_context: session.personaContext,
    completed_at: session.completedAt,
  };
}
