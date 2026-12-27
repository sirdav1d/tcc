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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  LEVEL_ONE_DECISION_NOTICES,
  PEDAGOGY_VIOLATION_FEEDBACK,
} from "@/constants/pedagogy";
import { LEAD_OPENED_LEVELS } from "@/constants/game";
import { leadAvatarIdForPersona } from "@/helpers/game/personas";
import type { GamePhase, LevelDefinition } from "@/types/domain";
import type { LevelOneDecision } from "@/types/pedagogy";
import type { AttemptView } from "@/types/simulation";
import type { ChatMessage, StreamState } from "@/types/simulation-ui";

type ChatModel = {
  bossLocked: boolean;
  feedback: string;
  failureCodes: string[];
  decisionNotice: LevelOneDecision | null;
  // The server's notice for the seller's last message, shown only while the match runs.
  negotiationNotices?: string[];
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
  // The game ended the conversation: Level 1 goes on with the decision and Level 2 with the written diagnosis.
  conversationClosed?: boolean;
  decision?: { prompt: string; onDecide: (decision: LevelOneDecision) => void } | null;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  introduction: string | null;
  // Level 3: the conversation opens with the seller's offer, still to be sent.
  offerPending?: boolean;
  onIntroduce: () => void;
  onSynchronize: () => void;
  onRestart: () => void;
  onReview: (origin?: HTMLElement) => void;
  // The attempt ended: the way to the result takes the place of the message field, and the conversation gets the room to be read.
  onShowResult?: (() => void) | null;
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
    title: lead?.name ?? (LEAD_OPENED_LEVELS.has(level.id) ? "Novo contato" : "Lead virtual"),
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
  const placeholder =
    LEAD_OPENED_LEVELS.has(model.level.id) &&
    model.messages.some(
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
  onOpenDrawer,
}: {
  model: ChatModel;
  backAction?: ReactNode;
  suggestion?: ReactNode;
  // Level 2: the written diagnosis, open in the place of the message field.
  drawer?: ReactNode;
  onOpenDrawer?: (() => void) | null;
}) {
  const heading = chatHeading(model);
  const avatarId = model.lead
    ? leadAvatarIdForPersona({ name: model.lead.name, role: model.lead.role })
    : null;
  const { inputDisabled, sendDisabled, placeholder } = composerState(model);
  const showTrainingFeedback =
    !LEAD_OPENED_LEVELS.has(model.level.id) ||
    model.streamState.status === "error" ||
    model.streamState.status === "interrupted";
  const violations = violationNotices(model);
  const hasNotice =
    violations.length > 0 ||
    model.streamState.status === "error" ||
    model.streamState.status === "interrupted";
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
        {showTrainingFeedback && (
          <ScrollArea
            className="max-h-48 **:data-[slot=scroll-area-viewport]:max-h-48"
            role="region"
            aria-label="Feedback do treino"
          >
            <TrainingFeedback model={model} />
          </ScrollArea>
        )}
        <ViolationAlert messages={violations} />
        {onOpenDrawer && (
          <Button variant="outline" className="w-full" onClick={onOpenDrawer}>
            <ChevronUp data-icon="inline-start" />
            Escrever diagnóstico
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
  const [introducing, setIntroducing] = useState(false);
  if (model.onShowResult)
    return (
      <Button className="w-full" onClick={model.onShowResult}>
        Avançar para o resultado
        <ArrowRight data-icon="inline-end" />
      </Button>
    );
  if (model.introduction !== null && !model.isStreaming)
    return (
      <IntroductionPrompt
        introduction={model.introduction}
        label={model.offerPending ? "Enviar proposta" : "Apresentar-se"}
        disabled={model.isBusy || model.bossLocked || model.awaitingLead}
        onIntroduce={() => {
          setIntroducing(true);
          model.onIntroduce();
        }}
      />
    );
  if (model.decision)
    return <DecisionPrompt {...model.decision} disabled={model.isBusy} />;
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
        autoFocus={introducing}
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

function DecisionPrompt({
  prompt,
  disabled,
  onDecide,
}: NonNullable<ChatModel["decision"]> & { disabled: boolean }) {
  const promptId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  // The field the player was typing in is gone. The focus goes to the group, so a stray Space or Enter decides nothing.
  useEffect(() => groupRef.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={groupRef}
      role="group"
      aria-labelledby={promptId}
      tabIndex={-1}
      className="flex w-full flex-col gap-3 outline-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:ease-out"
    >
      <p id={promptId} className="text-sm leading-6">
        {prompt}
      </p>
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
  onIntroduce,
}: {
  introduction: string;
  label: string;
  disabled: boolean;
  onIntroduce: () => void;
}) {
  const previewId = useId();
  return (
    <div className="flex w-full flex-col gap-3">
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
      <DropdownMenuContent align="end">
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

function TrainingFeedback({ model }: { model: ChatModel }) {
  const { streamState } = model;
  if (streamState.status === "error" || streamState.status === "interrupted")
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
  if (LEAD_OPENED_LEVELS.has(model.level.id)) return null;
  return (
    <Alert variant="muted" role={model.isStreaming ? "status" : undefined}>
      <AlertTitle className="text-[10px] uppercase">
        Feedback do treino
      </AlertTitle>
      <AlertDescription>
        {model.isStreaming ? "Lead respondendo…" : model.feedback}
      </AlertDescription>
    </Alert>
  );
}

// At Level 2 the server writes the notice, because it names the part of the summary to fix.
function violationNotices({ level, failureCodes, decisionNotice, conversationClosed, feedback, negotiationNotices }: ChatModel) {
  // Level 3 notices come from the negotiation alone; its failure codes would repeat them.
  if (level.id === 3) return negotiationNotices ?? [];
  if (!LEAD_OPENED_LEVELS.has(level.id)) return [];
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
