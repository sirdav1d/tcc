"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { AiQuotaDetails } from "@/components/ai-usage/quota-details";
import { CompanyContextSavedDialog } from "@/components/admin/company-context-saved-dialog";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { COMPANY_CONTEXT_SAVE_LABEL, TENANT_CONFIG_FIELD_LABELS, TENANT_CONFIG_MAX_MESSAGE_LENGTH, TENANT_CONFIG_SUMMARY_FIELDS } from "@/constants/tenant-config";
import { formatTenantConfigValue } from "@/helpers/tenant-config/brief";
import { useTenantConfigForm } from "@/hooks/use-tenant-config-form";
import { cn } from "@/lib/utils";
import type { TenantConfigDraft } from "@/types/tenant-config";

type ConfigModel = ReturnType<typeof useTenantConfigForm>;
type AnswerRef = RefObject<HTMLTextAreaElement | null>;

export function TenantConfigForm({ initialDraft }: { initialDraft: TenantConfigDraft }) {
  const model = useTenantConfigForm(initialDraft);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [welcome] = useState(() => Object.values(initialDraft).every((value) => value === null)
    ? "O que sua empresa vende?"
    : "O que você gostaria de atualizar nas informações da empresa?");
  return (
    <div className="grid min-h-0 gap-6 lg:flex-1 lg:grid-cols-2 lg:gap-8">
      <ConfigSummary model={model} />
      <ConfigConversation model={model} welcome={welcome} inputRef={inputRef} />
      <CompanyContextSavedDialog open={model.showSaveCelebration} onOpenChange={model.setShowSaveCelebration} returnFocusRef={inputRef} />
    </div>
  );
}

function ConfigSummary({ model }: { model: ConfigModel }) {
  const [expanded, setExpanded] = useState(false);
  const summaryId = useId();
  return (
    <section aria-label="Resumo" className="order-2 min-h-0 min-w-0 rounded-lg border bg-card p-5 lg:order-1 lg:flex lg:flex-col lg:pb-5">
      <h2 className="hidden font-heading text-3xl font-semibold tracking-tight lg:block">Resumo</h2>
      <button aria-controls={summaryId} aria-expanded={expanded} className="flex w-full items-center justify-between gap-3 text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden" onClick={() => setExpanded(!expanded)} type="button">
        Resumo
        <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} />
      </button>
      <div className={cn("mt-6 min-h-0 lg:flex lg:flex-1 lg:flex-col", !expanded && "hidden")} id={summaryId}>
        <div aria-label="Informações da empresa" className="min-h-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-4" role="region" tabIndex={0}>
          <dl className="space-y-6">
            {TENANT_CONFIG_SUMMARY_FIELDS.map((field) => (
              <div key={field}>
                <dt className="mb-2 text-xs font-medium text-muted-foreground">{TENANT_CONFIG_FIELD_LABELS[field]}</dt>
                <dd className={cn("wrap-break-word text-base leading-7", model.draft[field] === null ? "text-muted-foreground" : "text-foreground")}>
                  {formatTenantConfigValue(model.draft[field])}
                </dd>
              </div>
            ))}
          </dl>
          {model.hasChanges ? <p className="mt-4 text-sm text-muted-foreground">
            {model.isComplete ? "Revise o resumo antes de salvar." : "Continue a conversa para completar os itens pendentes."}
          </p> : null}
        </div>
        <Button className="mt-4 w-full shrink-0" disabled={!model.canSave} onClick={model.save} type="button">
          {model.isSaving ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : null}
          {COMPANY_CONTEXT_SAVE_LABEL}
        </Button>
      </div>
    </section>
  );
}

function ConfigConversation({ model, welcome, inputRef }: { model: ConfigModel; welcome: string; inputRef: AnswerRef }) {
  return (
    <section aria-label="Conversa sobre o contexto da empresa" className="order-1 flex h-[max(480px,68svh)] min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-card lg:order-2 lg:h-full">
      <h2 className="shrink-0 border-b px-5 py-3 text-sm font-medium">Preencha ou atualize as informações da sua empresa</h2>
      <Conversation className="min-h-0" initial="instant" resize="instant" aria-label="Mensagens sobre o contexto da empresa">
        <ConversationContent className="gap-5 p-5">
          <div className="text-sm leading-6">{welcome}</div>
          {model.messages.map((message, index) => (
            <div className={cn("max-w-[92%] wrap-break-word text-sm leading-6", message.role === "user" ? "ml-auto rounded-md bg-primary px-4 py-3 whitespace-pre-wrap text-primary-foreground" : "mr-auto")} key={index}>
              {message.role === "assistant" ? <MessageResponse>{message.content}</MessageResponse> : message.content}
            </div>
          ))}
          {model.isSending ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle aria-hidden className="size-4 animate-spin" />Atualizando o resumo...</p> : null}
        </ConversationContent>
        <ConversationScrollButton aria-label="Ver mensagens mais recentes" />
      </Conversation>
      <ConfigComposer model={model} inputRef={inputRef} />
    </section>
  );
}

function ConfigComposer({ model, inputRef }: { model: ConfigModel; inputRef: AnswerRef }) {
  const wasSending = useRef(false);

  useEffect(() => {
    if (wasSending.current && !model.isSending) {
      inputRef.current?.focus({ preventScroll: true });
    }
    wasSending.current = model.isSending;
  }, [model.isSending, inputRef]);

  return (
    <div className="shrink-0 p-4">
      {model.feedback.message ? (
        <div className="mb-3 text-sm text-muted-foreground" role={model.feedback.isError ? "alert" : "status"}>
          <p>{model.feedback.message}</p>
          {model.feedback.aiUsage ? <AiQuotaDetails usage={model.feedback.aiUsage} /> : null}
        </div>
      ) : null}
      <PromptInput onSubmit={() => model.send()}>
        <PromptInputBody>
          <PromptInputTextarea
            ref={inputRef}
            aria-label="Sua resposta"
            className="min-h-20 px-3 pt-3 text-sm lg:max-h-[min(12rem,20dvh)]"
            disabled={model.isPending}
            maxLength={TENANT_CONFIG_MAX_MESSAGE_LENGTH}
            onChange={(event) => model.setInput(event.target.value)}
            placeholder="Escreva sua resposta..."
            value={model.input}
          />
        </PromptInputBody>
        <PromptInputFooter className="justify-end px-3 pb-3">
          <PromptInputSubmit aria-label="Enviar resposta" disabled={!model.canSend} status={model.isSending ? "submitted" : "ready"} />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}
