"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleAlert,
  LoaderCircle,
  MessagesSquare,
  Trash2,
} from "lucide-react";
import { CompanyContextDeleteDialog } from "@/components/admin/company-context-delete-dialog";
import { CompanyContextSavedDialog } from "@/components/admin/company-context-saved-dialog";
import { BrandMark } from "@/components/brand/brand-mark";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Message, MessageAvatar, MessageContent } from "@/components/ui/message";
import {
  COMPANY_CONTEXT_DELETE_LABEL,
  COMPANY_CONTEXT_SAVE_LABEL,
  TENANT_CONFIG_FIELD_LABELS,
  TENANT_CONFIG_MAX_MESSAGE_LENGTH,
  TENANT_CONFIG_SUMMARY_FIELDS,
} from "@/constants/tenant-config";
import { sellerInitials } from "@/helpers/sellers";
import { formatTenantConfigValue } from "@/helpers/tenant-config/brief";
import { offerConditionsNote } from "@/helpers/tenant-config/format";
import { useTenantConfigForm } from "@/hooks/use-tenant-config-form";
import { cn } from "@/lib/utils";
import type {
  TenantConfigDraft,
  TenantConfigManager,
  TenantConfigMessage,
} from "@/types/tenant-config";

type ConfigModel = ReturnType<typeof useTenantConfigForm>;
type AnswerRef = RefObject<HTMLTextAreaElement | null>;
const MessageResponse = dynamic(() =>
  import("@/components/ai-elements/message").then(
    (module) => module.MessageResponse,
  ),
);

export function TenantConfigForm({
  initialDraft,
  manager,
}: {
  initialDraft: TenantConfigDraft;
  manager?: TenantConfigManager;
}) {
  const model = useTenantConfigForm(initialDraft);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const welcome = model.hasSavedContext
    ? "O que você gostaria de atualizar nas informações da empresa?"
    : "O que sua empresa vende?";
  return (
    <div className="grid min-h-0 gap-6 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)] xl:grid-cols-[minmax(0,1fr)_400px]">
      <ConfigConversation model={model} welcome={welcome} inputRef={inputRef} manager={manager} />
      <ConfigSummary model={model} deleteRef={deleteRef} />
      <CompanyContextDeleteDialog
        open={model.deleteConfirmationOpen}
        pending={model.isClearing}
        error={model.feedback.isError ? model.feedback.message : ""}
        onOpenChange={model.changeDeleteConfirmation}
        onConfirm={model.clear}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (model.hasContext ? deleteRef : inputRef).current?.focus({
            preventScroll: true,
          });
        }}
      />
      <CompanyContextSavedDialog
        open={model.showSaveCelebration}
        onOpenChange={model.setShowSaveCelebration}
        returnFocusRef={inputRef}
      />
    </div>
  );
}

function ConfigSummary({
  model,
  deleteRef,
}: {
  model: ConfigModel;
  deleteRef: RefObject<HTMLButtonElement | null>;
}) {
  const [expanded, setExpanded] = useState(false);
  const summaryId = useId();
  return (
    <Card
      variant="context-summary"
      role="region"
      aria-label="Resumo"
      className="min-h-0 min-w-0"
    >
      <CardHeader>
        <CardTitle>
          <h2 className="hidden lg:block">Resumo da empresa</h2>
          <Button
            aria-label="Resumo"
            aria-controls={summaryId}
            aria-expanded={expanded}
            className="w-full justify-between lg:hidden"
            onClick={() => setExpanded(!expanded)}
            size="inline"
            type="button"
            variant="ghost"
          >
            Resumo da empresa
            <ChevronDown
              data-icon="inline-end"
              className={cn("transition-transform", expanded && "rotate-180")}
            />
          </Button>
        </CardTitle>
      </CardHeader>
      <div
        className={cn(
          "min-h-0 flex-1 flex-col gap-6 lg:flex",
          expanded ? "flex" : "hidden",
        )}
        id={summaryId}
      >
        <CardContent
          aria-label="Informações da empresa"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          role="region"
          tabIndex={0}
        >
          <dl className="flex flex-col">
            {TENANT_CONFIG_SUMMARY_FIELDS.map((field) => (
              <ConfigSummaryField
                field={field}
                key={field}
                note={field === "offerConditions" ? offerConditionsNote(model.draft.offerConditions) : null}
                value={model.draft[field]}
              />
            ))}
          </dl>
        </CardContent>
        <CardFooter>
          <Button
            className="w-full shrink-0"
            disabled={!model.canSave}
            onClick={model.save}
            type="button"
          >
            {model.isSaving ? (
              <LoaderCircle
                aria-hidden
                data-icon="inline-start"
                className="animate-spin"
              />
            ) : null}
            {COMPANY_CONTEXT_SAVE_LABEL}
          </Button>
          <Button
            ref={deleteRef}
            className="w-full"
            variant="outline-destructive"
            disabled={!model.canDelete}
            onClick={() => model.changeDeleteConfirmation(true)}
            type="button"
          >
            <Trash2 data-icon="inline-start" />
            {COMPANY_CONTEXT_DELETE_LABEL}
          </Button>
        </CardFooter>
      </div>
    </Card>
  );
}

function ConfigSummaryField({
  field,
  note,
  value,
}: {
  field: keyof TenantConfigDraft;
  note: string | null;
  value: TenantConfigDraft[keyof TenantConfigDraft];
}) {
  const isComplete = value !== null;
  const Icon = isComplete ? CheckCircle2 : Circle;
  const label = TENANT_CONFIG_FIELD_LABELS[field];
  return (
    <div className="flex min-h-13 flex-col justify-center gap-2 border-b py-3 last:border-b-0">
      <dt className="flex items-center gap-3 text-[13px] leading-[1.45] text-muted-foreground">
        <Icon
          aria-label={`${isComplete ? "Preenchido" : "Pendente"}: ${label}`}
          role="img"
          className="size-3.5 shrink-0"
        />
        <span>{label}</span>
      </dt>
      <dd
        className={cn(
          "pl-6.5 text-sm leading-relaxed wrap-break-word",
          !isComplete && "sr-only",
        )}
      >
        {formatTenantConfigValue(value)}
      </dd>
      {note ? (
        <dd className="pl-6.5 text-[13px] leading-[1.45] text-muted-foreground">{note}</dd>
      ) : null}
    </div>
  );
}

function ConfigConversation({
  model,
  welcome,
  inputRef,
  manager,
}: {
  model: ConfigModel;
  welcome: string;
  inputRef: AnswerRef;
  manager?: TenantConfigManager;
}) {
  const hasConversation = model.messages.length > 0 || model.isSending;
  const showIntroduction = !model.briefing && !hasConversation;
  return (
    <Card
      variant="context-conversation"
      role="region"
      aria-label="Conversa sobre o contexto da empresa"
      className="h-[max(36rem,68svh)] min-h-0 min-w-0 lg:h-full"
    >
      <CardHeader className="shrink-0">
        <MessagesSquare
          aria-hidden
          className="size-4.5 text-muted-foreground"
        />
        <CardTitle>
          <h2>Conversa de configuração</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {/* The briefing gives its place to the conversation; the summary beside it still shows the company's data. */}
        {model.briefing && !hasConversation ? (
          <ConfigBriefing paragraphs={model.briefing} />
        ) : (
          <Conversation
            className="min-h-0"
            initial="instant"
            resize="instant"
            aria-label="Mensagens sobre o contexto da empresa"
          >
            <ConversationContent
              className={cn(
                "gap-5 p-5 lg:p-8",
                showIntroduction && "justify-center",
              )}
            >
              {showIntroduction ? (
                <ConfigIntroduction welcome={welcome} />
              ) : !model.briefing ? (
                <ConfigMessage role="assistant" content={welcome} />
              ) : null}
              {model.messages.map((message, index) => (
                <ConfigMessage {...message} manager={manager} key={index} />
              ))}
              {model.isSending ? (
                <ConfigMessage role="user" content={model.input.trim()} manager={manager} />
              ) : null}
              {model.isSending ? (
                <Message role="status">
                  <ConfigAvatar role="assistant" />
                  <MessageContent>
                    <Bubble size="lg" variant="outline">
                      <BubbleContent className="flex items-center gap-2 text-muted-foreground">
                        <LoaderCircle aria-hidden className="size-4 animate-spin" />
                       Pensando...
                      </BubbleContent>
                    </Bubble>
                  </MessageContent>
                </Message>
              ) : null}
            </ConversationContent>
            <ConversationScrollButton aria-label="Ver mensagens mais recentes" />
          </Conversation>
        )}
      </CardContent>
      <ConfigComposer model={model} inputRef={inputRef} />
    </Card>
  );
}

function ConfigBriefing({ paragraphs }: { paragraphs: string[] }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:p-8 lg:px-10 lg:py-8"
      tabIndex={0}
    >
      <h3
        id={titleId}
        className="font-heading text-2xl leading-tight font-semibold text-balance lg:text-3xl"
      >
        Briefing da empresa
      </h3>
      <div className="flex flex-col gap-4 text-base leading-relaxed text-muted-foreground lg:text-lg">
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <p className="text-sm text-muted-foreground p-6 bg-muted rounded-2xl">
        Este contexto orienta os treinos da sua equipe. Pode ajustar quando
        quiser.
      </p>
    </section>
  );
}

function ConfigIntroduction({ welcome }: { welcome: string }) {
  return (
    <Empty variant="conversation">
      <EmptyHeader className="w-full">
        <EmptyMedia>
          <Image
            alt=""
            src="/illustrations/company-context-start.webp"
            width={256}
            height={192}
            className="h-auto w-40 object-contain sm:w-64"
            priority
          />
        </EmptyMedia>
        <EmptyTitle>
          <h3>{welcome}</h3>
        </EmptyTitle>
        <EmptyDescription>
          Conte com suas palavras. O resumo será montado ao lado.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function ConfigMessage({
  role,
  content,
  manager,
}: TenantConfigMessage & { manager?: TenantConfigManager }) {
  const fromManager = role === "user";
  return (
    <Message align={fromManager ? "end" : "start"}>
      <ConfigAvatar role={role} manager={manager} />
      <MessageContent>
        <Bubble
          size="lg"
          variant={fromManager ? "tinted" : "outline"}
          align={fromManager ? "end" : "start"}
        >
          <BubbleContent className={cn(fromManager && "whitespace-pre-wrap")}>
            {fromManager ? content : <MessageResponse>{content}</MessageResponse>}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

// Decorative: the bubble alignment already tells who is speaking.
function ConfigAvatar({
  role,
  manager,
}: {
  role: TenantConfigMessage["role"];
  manager?: TenantConfigManager;
}) {
  if (role === "assistant") {
    return (
      <MessageAvatar aria-hidden className="size-8 text-foreground">
        <BrandMark compact />
      </MessageAvatar>
    );
  }
  return (
    <MessageAvatar aria-hidden>
      <Avatar>
        {manager?.avatarSrc ? <AvatarImage src={manager.avatarSrc} alt="" /> : null}
        <AvatarFallback>{manager ? sellerInitials(manager.name) : null}</AvatarFallback>
      </Avatar>
    </MessageAvatar>
  );
}

function ConfigComposer({
  model,
  inputRef,
}: {
  model: ConfigModel;
  inputRef: AnswerRef;
}) {
  const wasWorking = useRef(false);
  const isWorking = model.isSending || model.isClearing;

  useEffect(() => {
    if (wasWorking.current && !isWorking && !model.deleteConfirmationOpen) {
      inputRef.current?.focus({ preventScroll: true });
    }
    wasWorking.current = isWorking;
  }, [isWorking, model.deleteConfirmationOpen, inputRef]);

  return (
    <CardFooter className="shrink-0 flex-col items-stretch">
      {model.feedback.message && !model.deleteConfirmationOpen ? (
        <Alert
          className="mb-3"
          variant={model.feedback.isError ? "destructive" : "success"}
          role={model.feedback.isError ? "alert" : "status"}
        >
          {model.feedback.isError ? (
            <CircleAlert aria-hidden="true" />
          ) : (
            <CheckCircle2 aria-hidden="true" />
          )}
          <AlertDescription>{model.feedback.message}</AlertDescription>
        </Alert>
      ) : null}
      <PromptInput onSubmit={() => model.send()}>
        <PromptInputBody>
          <PromptInputTextarea
            ref={inputRef}
            aria-label="Sua resposta"
            className="min-h-20 px-4 pt-3 text-sm lg:max-h-[min(12rem,20dvh)]"
            disabled={model.isPending}
            maxLength={TENANT_CONFIG_MAX_MESSAGE_LENGTH}
            onChange={(event) => model.setInput(event.target.value)}
            placeholder={
              model.briefing
                ? "Descreva o que deseja alterar no contexto..."
                : "Escreva sua resposta..."
            }
            // The message being sent is already in the conversation; it comes back here if sending fails.
            value={model.isSending ? "" : model.input}
          />
        </PromptInputBody>
        <PromptInputFooter className="justify-end px-3 pb-3">
          <PromptInputSubmit
            aria-label="Enviar resposta"
            className="size-9"
            disabled={!model.canSend}
            status={model.isSending ? "submitted" : "ready"}
          >
            {model.isSending ? null : <ArrowUp aria-hidden />}
          </PromptInputSubmit>
        </PromptInputFooter>
      </PromptInput>
    </CardFooter>
  );
}
