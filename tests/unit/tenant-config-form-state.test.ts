import { describe, expect, it } from "vitest";
import { EMPTY_TENANT_CONFIG_DRAFT } from "@/constants/tenant-config";
import { getTenantConfigFormState } from "@/helpers/tenant-config/form-state";
import { tenantConfigPayload } from "./support/tenant-config";

const baseline = { draft: tenantConfigPayload, savedDraft: tenantConfigPayload, input: "", messageCount: 0, isPending: false, conversationFits: false };

describe("company context form availability", () => {
  it("allows deleting existing context while unchanged data cannot be saved again", () => {
    expect(getTenantConfigFormState(baseline)).toMatchObject({ canSave: false, canDelete: true, hasSavedContext: true });
  });

  it("disables all mutations while any operation is pending", () => {
    expect(getTenantConfigFormState({ ...baseline, draft: { ...tenantConfigPayload, averageTicket: 2000 }, conversationFits: true, isPending: true }))
      .toMatchObject({ canSend: false, canSave: false, canDelete: false });
  });

  it("does not offer deletion when all data and messages have been cleared", () => {
    expect(getTenantConfigFormState({ ...baseline, draft: EMPTY_TENANT_CONFIG_DRAFT, savedDraft: EMPTY_TENANT_CONFIG_DRAFT }))
      .toMatchObject({ canDelete: false, hasContext: false, hasSavedContext: false, hasChanges: false });
  });

  it("can clear an unsent correction or an incomplete local conversation", () => {
    const empty = { ...baseline, draft: EMPTY_TENANT_CONFIG_DRAFT, savedDraft: EMPTY_TENANT_CONFIG_DRAFT };
    expect(getTenantConfigFormState({ ...empty, input: "Uma resposta em elaboração." })).toMatchObject({ canDelete: true, canSave: false });
    expect(getTenantConfigFormState({ ...empty, messageCount: 2 })).toMatchObject({ canDelete: true, canSave: false });
    expect(getTenantConfigFormState({ ...empty, draft: { ...EMPTY_TENANT_CONFIG_DRAFT, market: "Tecnologia" } })).toMatchObject({ canDelete: true, canSave: false });
  });

  it("enables saving when only the offered conditions change", () => {
    expect(getTenantConfigFormState({ ...baseline, draft: { ...tenantConfigPayload, offerConditions: ["Garantia de 1 ano"] } }))
      .toMatchObject({ canSave: true, isComplete: true });
  });

  it("is incomplete while icpCriteria is null", () => {
    expect(getTenantConfigFormState({ ...baseline, draft: { ...tenantConfigPayload, icpCriteria: null } }))
      .toMatchObject({ isComplete: false, canSave: false });
    expect(getTenantConfigFormState(baseline)).toMatchObject({ isComplete: true });
  });
});
