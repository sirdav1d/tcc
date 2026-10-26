"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clearTenantConfigAction, continueTenantConfigAction, saveTenantConfigDraftAction } from "@/actions/onboarding";
import { EMPTY_TENANT_CONFIG_DRAFT, TENANT_CONFIG_AI_ERROR, TENANT_CONFIG_DELETE_ERROR } from "@/constants/tenant-config";
import { buildTenantConfigBriefing } from "@/helpers/tenant-config/brief";
import { compactTenantConfigMessages } from "@/helpers/tenant-config/conversation";
import { formatTenantConfigError, getTenantConfigExtractionStatus } from "@/helpers/tenant-config/format";
import { getTenantConfigFormState } from "@/helpers/tenant-config/form-state";
import { tenantConfigConversationSchema } from "@/lib/validation/onboarding";
import type { TenantConfigDraft, TenantConfigMessage } from "@/types/tenant-config";
import type { AiUsageErrorPayload } from "@/types/ai-usage";

export function useTenantConfigForm(initialDraft: TenantConfigDraft) {
  const router = useRouter();
  const [showSaveCelebration, setShowSaveCelebration] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [{ draft, deferredFields }, setDraftState] = useState({ draft: initialDraft, deferredFields: [] as Array<keyof TenantConfigDraft> });
  const [savedDraft, setSavedDraft] = useState(initialDraft);
  const [messages, setMessages] = useState<TenantConfigMessage[]>([]);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean; aiUsage?: AiUsageErrorPayload }>({ message: "", isError: false });
  const [isPending, startTransition] = useTransition();
  const [activeOperation, setActiveOperation] = useState<"send" | "save" | "clear">("send");
  const operation = useRef<"send" | "save" | "clear" | null>(null);
  const proposedMessages: TenantConfigMessage[] = [...messages, { role: "user", content: input.trim() }];
  const request = {
    confirmedDraft: draft,
    confirmedDeferredFields: deferredFields,
    messages: compactTenantConfigMessages(proposedMessages),
  };
  const conversationFits = tenantConfigConversationSchema.safeParse(request).success;
  const availability = getTenantConfigFormState({ draft, savedDraft, input, messageCount: messages.length, isPending, conversationFits });
  const { canSend, canSave, canDelete } = availability;
  const pendingOperation = isPending ? activeOperation : null;

  function changeDeleteConfirmation(open: boolean) {
    if (isPending) return;
    setDeleteConfirmationOpen(open);
    setFeedback({ message: "", isError: false });
  }

  function clear() {
    if (!canDelete || operation.current) return;
    operation.current = "clear";
    setActiveOperation("clear");
    setFeedback({ message: "", isError: false });
    startTransition(async () => {
      try {
        const result = await clearTenantConfigAction();
        if (!result.ok) {
          setFeedback({ message: result.error, isError: true });
          return;
        }
        setDraftState({ draft: { ...EMPTY_TENANT_CONFIG_DRAFT }, deferredFields: [] });
        setSavedDraft({ ...EMPTY_TENANT_CONFIG_DRAFT });
        setMessages([]);
        setInput("");
        setShowSaveCelebration(false);
        setDeleteConfirmationOpen(false);
        setFeedback({ message: result.mode === "demo" ? "Contexto limpo nesta demonstração. Nenhuma informação foi alterada no banco." : "Contexto excluído. Conte sobre a empresa para configurar os próximos treinos.", isError: false });
        router.refresh();
      } catch {
        setFeedback({ message: TENANT_CONFIG_DELETE_ERROR, isError: true });
      } finally {
        operation.current = null;
      }
    });
  }

  function send() {
    if (!canSend || operation.current) return;
    operation.current = "send";
    setActiveOperation("send");
    setFeedback({ message: "", isError: false });
    startTransition(async () => {
      try {
        const result = await continueTenantConfigAction(request);
        if (!result.ok) {
          setFeedback({ message: result.error, isError: true, aiUsage: result.aiUsage });
          return;
        }
        setDraftState({ draft: result.draft, deferredFields: result.deferredFields });
        setMessages([...proposedMessages, { role: "assistant", content: result.reply }]);
        setInput("");
      } catch {
        setFeedback({ message: TENANT_CONFIG_AI_ERROR, isError: true });
      } finally {
        operation.current = null;
      }
    });
  }

  function save() {
    if (!canSave || operation.current) return;
    operation.current = "save";
    setActiveOperation("save");
    setFeedback({ message: "", isError: false });
    startTransition(async () => {
      try {
        const result = await saveTenantConfigDraftAction(draft);
        if (!result.ok) {
          setFeedback({ message: formatTenantConfigError(result), isError: true });
          return;
        }
        if (result.mode === "persisted") {
          setSavedDraft(draft);
          setShowSaveCelebration(true);
        }
        setFeedback({ message: getTenantConfigExtractionStatus(result.mode), isError: false });
        router.refresh();
      } catch {
        setFeedback({ message: formatTenantConfigError(null), isError: true });
      } finally {
        operation.current = null;
      }
    });
  }

  return {
    ...availability,
    briefing: buildTenantConfigBriefing(savedDraft),
    changeDeleteConfirmation, clear, deleteConfirmationOpen,
    draft, messages, input, setInput, feedback, isPending,
    isSending: pendingOperation === "send",
    isSaving: pendingOperation === "save",
    isClearing: pendingOperation === "clear",
    send, save, showSaveCelebration, setShowSaveCelebration,
  };
}
