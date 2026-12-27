"use client";

import {
  ArrowRight,
  ArrowUp,
  ChevronUp,
  CircleAlert,
  Ellipsis,
  RotateCcw,
  Swords,
  UserRound,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MessageResponse } from "@/components/ai-elements/message";
import { BossCountdown } from "@/components/simulation/boss-countdown";
import { MeetingPrompt } from "@/components/simulation/meeting-prompt";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Message,
  MessageContent,
  MessageHeader,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";
import {
  LEVEL_ONE_DECISION_NOTICES,
  PEDAGOGY_VIOLATION_FEEDBACK,
} from "@/constants/pedagogy";
import { leadAvatarIdForPersona } from "@/helpers/game/personas";
import { useGroupFocus } from "@/hooks/use-group-focus";
import { useSmoothHeight } from "@/hooks/use-smooth-height";
import type { GamePhase, LevelDefinition } from "@/types/domain";
import type { LevelOneDecision } from "@/types/pedagogy";
import type { AttemptSale, AttemptView } from "@/types/simulation";
import type { ChatMessage, StreamState } from "@/types/simulation-ui";

type ChatModel = {
  bossLocked: boolean;
  feedback: string;
  failureCodes: string[];
  decisionNotice: LevelOneDecision | null;
  // The negotiation's own notice for the seller's last message, shown only while the match runs; null outside a negotiation.
  negotiationNotices?: string[] | null;
  input: string;
  isBusy: boolean;
  isStreaming: boolean;
  level: LevelDefinition;
  messages: ChatMessage[];
  phase: GamePhase;
  streamState: StreamState;
  awaitingLead: boolean;
  lead: AttemptView["lead"];
  remainingMs: number | null;
  // The game closed the field: Levels 1, 4 and 5 go on with the decision, Level 2 with the written diagnosis and Level 5 with the meeting.
  conversationClosed?: boolean;
  decision?: { prompt: string; explained: boolean; onDecide: (decision: LevelOneDecision) => void } | null;
  meeting?: { slots: NonNullable<AttemptSale["slots"]>; onChoose: (label: string) => void } | null;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  introduction: string | null;
  // The seller's offer is still to be sent: it opens the conversation at Level 3 and comes in the middle of it at Level 4.
  offerPending?: boolean;
  onIntroduce: () => void;
  onSynchronize: () => void;
  onRestart: () => void;
  onReview: (origin?: HTMLElement) => void;
  // The attempt ended: the way to the result takes the place of the message field, and the conversation gets the room to be read.
  onShowResult?: (() => void) | null;
  // Why the match ended, when no message of the conversation says it.
  ending?: string | null;
};

function chatHeading({
  lead,
  level,
  phase,
}: Pick<ChatModel, "lead" | "level" | "phase">) {
  if (phase === "boss")
    return {
      title: level.boss?.title ?? level.title,
      subtitle: lead?.name ?? "O tempo ativo do desafio é limitado",
    };
  return {
    title: lead?.name ?? "Novo contato",
    subtitle: null,
  };
}

function composerState(model: ChatModel) {
  const locked = model.bossLocked || Boolean(model.conversationClosed);
  const sendDisabled =
    !model.input.trim() ||
    model.isBusy ||
    model.isStreaming ||
    locked ||
    model.awaitingLead;
  const placeholder = model.messages.some(
    (message) => message.role === "assistant" && message.content,
  )
    ? "Responda ao lead"
    : "Digite a próxima abordagem do SDR";
  return {
    inputDisabled: locked || model.awaitingLead,
    sendDisabled,
    placeholder,
  };
}

export function SimulationChat({
  model,
  backAction,
  suggestion,
  drawer,
  opener,
}: {
  model: ChatModel;
  backAction?: ReactNode;
  suggestion?: ReactNode;
  // The diagnosis of Level 2 or the report of Level 5, open in the place of the message field, and the button that opens it.
  drawer?: ReactNode;
  opener?: { label: string; onOpen: () => void } | null;
}) {
  const heading = chatHeading(model);
  const avatarId = model.lead
    ? leadAvatarIdForPersona({ name: model.lead.name, role: model.lead.role })
    : null;
  const { inputDisabled, sendDisabled, placeholder } = composerState(model);
  const openerRef = useFocusAfterDrawer(Boolean(drawer));
  const writingRef = useSmoothHeight<HTMLDivElement>(Boolean(drawer));
  const failed =
    model.streamState.status === "error" ||
    model.streamState.status === "interrupted";
  const violations = violationNotices(model);
  const hasNotice = violations.length > 0 || failed;
  return (
    <Card variant="arena" aria-label="Conversa simulada">
      <CardHeader
        className={model.phase === "boss" ? "surface-inverted" : undefined}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar>
            {avatarId && (
              <AvatarImage
                src={`/illustrations/avatars/${avatarId}.webp`}
                alt=""
              />
            )}
            <AvatarFallback>
              {model.phase === "boss" ? <Swords /> : <UserRound />}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="font-heading text-[15px] font-semibold">
              {heading.title}
            </h2>
            {heading.subtitle && (
              <p className="text-[11px] text-muted-foreground">
                {heading.subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4">
          {model.remainingMs !== null && (
            <BossCountdown remainingMs={model.remainingMs} />
          )}
          <ConversationActions model={model} />
        </div>
      </CardHeader>
      <CardContent>
        <MessageScrollerProvider autoScroll defaultScrollPosition="end">
          <FollowLatestMessage
            trigger={`${model.messages.at(-1)?.id}:${hasNotice}:${Boolean(drawer)}:${Boolean(model.onShowResult)}`}
          />
          <MessageScroller
            role="log"
            aria-label="Conversa com o lead"
            aria-live="polite"
          >
            <MessageScrollerViewport aria-label="Mensagens" tabIndex={0}>
              <MessageScrollerContent className="gap-4 p-4 sm:p-6">
                {model.messages.length === 0 && (
                  <EmptyConversation model={model} />
                )}
                {model.messages.map((message) => (
                  <MessageScrollerItem key={message.id} messageId={message.id}>
                    <SimulationMessage
                      leadName={model.lead?.name}
                      message={message}
                      streaming={
                        model.isStreaming && message.id === "streaming"
                      }
                    />
                  </MessageScrollerItem>
                ))}
              </MessageScrollerContent>
            </MessageScrollerViewport>
          </MessageScroller>
        </MessageScrollerProvider>
      </CardContent>
      <CardFooter>
        {failed && <SendFailure model={model} />}
        <ViolationAlert messages={violations} />
        <div ref={writingRef} className="flex w-full min-w-0 shrink-0 flex-col gap-3 empty:hidden">
          {opener && (
            <Button ref={openerRef} variant="outline" className="w-full" onClick={opener.onOpen}>
              <ChevronUp data-icon="inline-start" />
              {opener.label}
            </Button>
          )}
          {drawer || (
            <ComposerArea
              model={model}
              inputDisabled={inputDisabled}
              sendDisabled={sendDisabled}
              placeholder={placeholder}
              suggestion={suggestion}
            />
          )}
        </div>
        {backAction && <div className="flex w-full">{backAction}</div>}
      </CardFooter>
    </Card>
  );
}

function EmptyConversation({ model }: { model: ChatModel }) {
  if (model.awaitingLead)
    return model.offerPending && model.isStreaming ? (
      <Empty>
        <Spinner aria-hidden />
        <EmptyDescription>Preparando a sua proposta…</EmptyDescription>
      </Empty>
    ) : null;
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>Comece a conversa</EmptyTitle>
        <EmptyDescription>
          {model.offerPending
            ? "Envie a proposta para o lead e leia a resposta dele."
            : "Envie sua primeira abordagem para conhecer o contexto do lead."}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function ComposerArea({
  model,
  inputDisabled,
  sendDisabled,
  placeholder,
  suggestion,
}: {
  model: ChatModel;
  inputDisabled: boolean;
  sendDisabled: boolean;
  placeholder: string;
  suggestion?: ReactNode;
}) {
  // After a button that took the place of the field, the field gets the focus back.
  const [returning, setReturning] = useState(false);
  if (model.onShowResult)
    return <ShowResult ending={model.ending ?? null} onShowResult={model.onShowResult} />;
  if (model.introduction !== null && !model.isStreaming)
    return (
      <IntroductionPrompt
        introduction={model.introduction}
        label={model.offerPending ? "Enviar proposta" : "Apresentar-se"}
        disabled={model.isBusy || model.bossLocked || model.awaitingLead}
        onIntroduce={() => {
          setReturning(true);
          model.onIntroduce();
        }}
        midConversation={model.messages.some((message) => message.role === "user")}
      />
    );
  const { decision } = model;
  if (decision)
    return (
      <DecisionPrompt
        prompt={decision.prompt}
        explained={decision.explained}
        disabled={model.isBusy}
        onDecide={(choice) => {
          setReturning(true);
          decision.onDecide(choice);
        }}
      />
    );
  if (model.meeting)
    return <MeetingPrompt {...model.meeting} leadName={model.lead?.name} disabled={model.isBusy} />;
  if (model.level.id === 1 && model.conversationClosed) return null;
  return (
    <>
    {/* On narrow screens the side panel sits below the fold, so its suggestion shows up here instead. */}
    {suggestion && (
      <div aria-live={model.phase === "boss" ? "polite" : undefined} className="flex w-full flex-col gap-1 empty:sr-only lg:hidden">
        {suggestion}
      </div>
    )}
    <InputGroup controlSize="composer">
      <InputGroupTextarea
        className="max-h-40 resize-none overflow-y-auto"
        aria-label="Mensagem ao lead"
        autoFocus={returning && !isTypingElsewhere()}
        disabled={inputDisabled}
        placeholder={placeholder}
        rows={2}
        value={model.input}
        onChange={(event) => model.onInputChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            if (!sendDisabled) model.onSubmit();
          }
        }}
      />
      <InputGroupAddon align="block-end">
        <span className="text-xs text-muted-foreground">
          Ctrl + Enter para enviar
        </span>
        <InputGroupButton
          className="ml-auto"
          size="icon-sm"
          variant="default"
          aria-label="Enviar mensagem"
          disabled={sendDisabled}
          onClick={model.onSubmit}
        >
          <ArrowUp />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
    </>
  );
}

// The focus only comes here when there is no last message to read: with one, a stray Enter would skip it.
function ShowResult({ ending, onShowResult }: { ending: string | null; onShowResult: () => void }) {
  const endingId = useId();
  const buttonRef = useGroupFocus<HTMLButtonElement>(ending !== null);
  return (
    <>
      {ending && (
        <Alert id={endingId} variant="destructive">
          <CircleAlert />
          <AlertDescription>{ending}</AlertDescription>
        </Alert>
      )}
      <Button ref={buttonRef} className="w-full" aria-describedby={ending ? endingId : undefined} onClick={onShowResult}>
        Avançar para o resultado
        <ArrowRight data-icon="inline-end" />
      </Button>
    </>
  );
}

// At Level 5 the player may be filling in the CRM while the lead answers.
function isTypingElsewhere() {
  return Boolean(document.activeElement?.matches("input, textarea"));
}

// The button that opened the drawer gets the focus back when it closes.
function useFocusAfterDrawer(open: boolean) {
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) openerRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);
  return openerRef;
}

function DecisionPrompt({
  prompt,
  explained,
  disabled,
  onDecide,
}: NonNullable<ChatModel["decision"]> & { disabled: boolean }) {
  const promptId = useId();
  const groupRef = useGroupFocus();
  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={explained ? undefined : prompt}
      aria-labelledby={explained ? promptId : undefined}
      tabIndex={-1}
      className="flex w-full flex-col gap-3 outline-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:ease-out"
    >
      {explained && <p id={promptId} className="text-sm leading-6">{prompt}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          variant="success-solid"
          disabled={disabled}
          onClick={() => onDecide("qualify")}
        >
          Qualificar lead
        </Button>
        <Button
          variant="destructive-solid"
          disabled={disabled}
          onClick={() => onDecide("disqualify")}
        >
          Desqualificar lead
        </Button>
      </div>
    </div>
  );
}

function IntroductionPrompt({
  introduction,
  label,
  disabled,
  midConversation,
  onIntroduce,
}: {
  introduction: string;
  label: string;
  disabled: boolean;
  // The prompt took the field away while the player was using it.
  midConversation: boolean;
  onIntroduce: () => void;
}) {
  const previewId = useId();
  const groupRef = useGroupFocus(midConversation);
  return (
    <div ref={groupRef} role="group" aria-labelledby={previewId} tabIndex={-1} className="flex w-full flex-col gap-3 outline-none">
      <Bubble size="lg" variant="tinted" align="end">
        <BubbleContent>
          <span id={previewId} className="whitespace-pre-line">{introduction}</span>
        </BubbleContent>
      </Bubble>
      <Button
        className="w-full"
        disabled={disabled}
        aria-describedby={previewId}
        onClick={onIntroduce}
      >
        {label}
      </Button>
    </div>
  );
}

// When the chat grows, the browser pulls scrollTop back and the scroller takes it for the player scrolling up.
// Partial text keeps the same trigger, so the player can still scroll up while the lead writes.
function FollowLatestMessage({ trigger }: { trigger: string }) {
  const { scrollToEnd } = useMessageScroller();
  const followed = useRef(trigger);
  useEffect(() => {
    if (followed.current === trigger) return;
    followed.current = trigger;
    scrollToEnd();
  }, [scrollToEnd, trigger]);
  return null;
}

function SimulationMessage({
  leadName,
  message,
  streaming,
}: {
  leadName?: string;
  message: ChatMessage;
  streaming: boolean;
}) {
  if (!message.content && !streaming) return null;
  const seller = message.role === "user";
  return (
    <Message align={seller ? "end" : "start"}>
      <MessageContent className="gap-1.5">
        <MessageHeader className="px-0 text-[11px]">
          {seller
            ? "Você"
            : streaming
              ? `${leadName ?? "Lead virtual"} · respondendo`
              : (leadName ?? "Lead virtual")}
        </MessageHeader>
        <Bubble
          size="lg"
          variant={seller ? "tinted" : "outline"}
          align={seller ? "end" : "start"}
        >
          <BubbleContent>
            {seller ? (
              <span className="whitespace-pre-line">{message.content}</span>
            ) : message.content ? (
              <MessageResponse>{message.content}</MessageResponse>
            ) : (
              <Spinner aria-label="Lead respondendo" />
            )}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function ConversationActions({ model }: { model: ChatModel }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          size="icon-compact"
          variant="ghost"
          aria-label="Ações da conversa"
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max">
        <DropdownMenuGroup>
          <DropdownMenuItem
            onSelect={() => model.onReview(triggerRef.current ?? undefined)}
          >
            Revisar fundamentos
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={model.isBusy}
            onSelect={model.onSynchronize}
          >
            Atualizar conversa
          </DropdownMenuItem>
          <DropdownMenuItem disabled={model.isBusy} onSelect={model.onRestart}>
            <RotateCcw />
            Reiniciar conversa
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SendFailure({ model }: { model: ChatModel }) {
  const { streamState } = model;
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>
        {streamState.status === "interrupted"
          ? "Envio não confirmado"
          : "Não foi possível continuar"}
      </AlertTitle>
      <AlertDescription>
        <p>{streamState.message}</p>
        <Button
          size="sm"
          variant="outline"
          disabled={model.isBusy}
          onClick={model.onSynchronize}
        >
          Atualizar conversa
        </Button>
      </AlertDescription>
    </Alert>
  );
}

// At Level 2 the server writes the notice, because it names the part of the summary to fix.
function violationNotices({ level, failureCodes, decisionNotice, conversationClosed, feedback, negotiationNotices }: ChatModel) {
  // In a negotiation the notices are its own alone; the failure codes would repeat them.
  if (negotiationNotices) return negotiationNotices;
  const messages = violationMessages(
    failureCodes,
    conversationClosed ? null : decisionNotice,
  );
  return level.id === 2 && messages.length ? [feedback] : messages;
}

function violationMessages(
  failureCodes: string[],
  decisionNotice: LevelOneDecision | null,
) {
  const messages = [
    ...new Set(
      failureCodes
        .filter((code) => code.startsWith("violated:"))
        .map(
          (code) => PEDAGOGY_VIOLATION_FEEDBACK[code.slice("violated:".length)],
        )
        .filter(Boolean),
    ),
  ];
  return decisionNotice
    ? [...messages, LEVEL_ONE_DECISION_NOTICES[decisionNotice]]
    : messages;
}

function ViolationAlert({ messages }: { messages: string[] }) {
  if (!messages.length) return null;
  return (
    <Alert variant="destructive" className="py-2.5">
      <CircleAlert />
      <AlertDescription>{messages.join(" ")}</AlertDescription>
    </Alert>
  );
}
