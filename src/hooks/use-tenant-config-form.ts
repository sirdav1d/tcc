"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { continueTenantConfigAction, saveTenantConfigDraftAction } from "@/actions/onboarding";
import { TENANT_CONFIG_AI_ERROR } from "@/constants/tenant-config";
import { toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import { compactTenantConfigMessages } from "@/helpers/tenant-config/conversation";
import { formatTenantConfigError, getTenantConfigExtractionStatus } from "@/helpers/tenant-config/format";
import { tenantConfigConversationSchema } from "@/lib/validation/onboarding";
import type { TenantConfigDraft, TenantConfigMessage } from "@/types/tenant-config";
import type { AiUsageErrorPayload } from "@/types/ai-usage";

export function useTenantConfigForm(initialDraft: TenantConfigDraft) {
  const router = useRouter();
  const [showSaveCelebration, setShowSaveCelebration] = useState(false);
  const [{ draft, deferredFields }, setDraftState] = useState({ draft: initialDraft, deferredFields: [] as Array<keyof TenantConfigDraft> });
  const [savedDraft, setSavedDraft] = useState(initialDraft);
  const [messages, setMessages] = useState<TenantConfigMessage[]>([]);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean; aiUsage?: AiUsageErrorPayload }>({ message: "", isError: false });
  const [isPending, startTransition] = useTransition();
  const [activeOperation, setActiveOperation] = useState<"send" | "save">("send");
  const operation = useRef<"send" | "save" | null>(null);
  const proposedMessages: TenantConfigMessage[] = [...messages, { role: "user", content: input.trim() }];
  const request = {
    confirmedDraft: draft,
    confirmedDeferredFields: deferredFields,
    messages: compactTenantConfigMessages(proposedMessages),
  };
  const conversationFits = tenantConfigConversationSchema.safeParse(request).success;
  const canSend = !isPending && conversationFits;
  const hasChanges = JSON.stringify(draft) !== JSON.stringify(savedDraft);
  const isComplete = toSavableTenantConfig(draft) !== null;
  const canSave = !isPending && !input.trim() && hasChanges && isComplete;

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
    draft, messages, input, setInput, feedback, isPending, canSend, canSave, hasChanges, isComplete,
    isSending: isPending && activeOperation === "send",
    isSaving: isPending && activeOperation === "save",
    send, save, showSaveCelebration, setShowSaveCelebration,
  };
}
