import { toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import type { TenantConfigDraft } from "@/types/tenant-config";

export function getTenantConfigFormState({ draft, savedDraft, input, messageCount, isPending, conversationFits }: {
  draft: TenantConfigDraft;
  savedDraft: TenantConfigDraft;
  input: string;
  messageCount: number;
  isPending: boolean;
  conversationFits: boolean;
}) {
  const hasChanges = JSON.stringify(draft) !== JSON.stringify(savedDraft);
  const isComplete = toSavableTenantConfig(draft) !== null;
  const hasSavedContext = Object.values(savedDraft).some((value) => value !== null);
  const hasContext = hasSavedContext || Object.values(draft).some((value) => value !== null) || messageCount > 0 || Boolean(input.trim());
  return {
    hasChanges, isComplete, hasSavedContext, hasContext,
    canSend: !isPending && conversationFits,
    canSave: !isPending && !input.trim() && hasChanges && isComplete,
    canDelete: !isPending && hasContext,
  };
}
