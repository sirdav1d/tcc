"use client";

import { ArrowUp, CircleAlert, Ellipsis, RotateCcw, Square, Swords, UserRound } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { MessageResponse } from "@/components/ai-elements/message";
import { BossCountdown } from "@/components/simulation/boss-countdown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { Message, MessageContent, MessageHeader } from "@/components/ui/message";
import { MessageScroller, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LEAD_INBOUND_CHANNEL_LABEL } from "@/constants/personas";
import type { GamePhase, LevelDefinition } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";
import type { ChatMessage, StreamState } from "@/types/simulation-ui";

type ChatModel = {
  bossLocked: boolean; feedback: string; input: string; isBusy: boolean; isStreaming: boolean;
  level: LevelDefinition; messages: ChatMessage[]; phase: GamePhase; streamState: StreamState;
  awaitingLead: boolean; lead: AttemptView["lead"]; remainingMs: number | null; onCancel: () => void; onInputChange: (value: string) => void; onSubmit: () => void;
  onSynchronize: () => void; onRestart: () => void; onReview: (origin?: HTMLElement) => void;
};

function levelOneHeading({ lead, level, phase }: Pick<ChatModel, "lead" | "level" | "phase">) {
  const name = lead?.name ?? "Novo contato";
  if (phase === "boss") return { title: level.boss?.title, subtitle: `${name} · via ${LEAD_INBOUND_CHANNEL_LABEL}` };
  return { title: name, subtitle: `via ${LEAD_INBOUND_CHANNEL_LABEL}` };
}

function chatHeading({ lead, level, phase }: Pick<ChatModel, "lead" | "level" | "phase">) {
  if (level.id === 1) return levelOneHeading({ lead, level, phase });
  if (phase === "boss") return { title: level.boss?.title, subtitle: lead ? `${lead.name} · ${lead.role}` : "O tempo ativo do desafio é limitado" };
  return { title: lead?.name ?? "Lead virtual", subtitle: lead?.role ?? "Conversa simulada com IA" };
}

function composerState(model: ChatModel) {
  const sendDisabled = (!model.isStreaming && (!model.input.trim() || model.isBusy)) || model.bossLocked || model.awaitingLead;
  const placeholder = model.level.id === 1 && model.messages.some((message) => message.role === "assistant" && message.content) ? "Responda ao lead" : "Digite a próxima abordagem do SDR";
  return { inputDisabled: model.bossLocked || model.awaitingLead, sendDisabled, placeholder };
}

export function SimulationChat({ model, backAction }: { model: ChatModel; backAction?: ReactNode }) {
  const heading = chatHeading(model);
  const { inputDisabled, sendDisabled, placeholder } = composerState(model);
  return <Card variant="arena" aria-label="Conversa simulada">
    <CardHeader className={model.phase === "boss" ? "surface-inverted" : undefined}>
      <div className="flex min-w-0 items-center gap-2.5"><Avatar><AvatarFallback>{model.phase === "boss" ? <Swords /> : <UserRound />}</AvatarFallback></Avatar><div className="flex min-w-0 flex-col gap-0.5"><h2 className="font-heading text-[15px] font-semibold">{heading.title}</h2><p className="text-[11px] text-muted-foreground">{heading.subtitle}</p></div></div>
      <div className="flex items-center gap-4">{model.remainingMs !== null && <BossCountdown remainingMs={model.remainingMs} />}<ConversationActions model={model} /></div>
    </CardHeader>
    <CardContent>
      <MessageScrollerProvider autoScroll defaultScrollPosition="end"><MessageScroller role="log" aria-label="Conversa com o lead" aria-live="polite"><MessageScrollerViewport aria-label="Mensagens" tabIndex={0}><MessageScrollerContent className="gap-4 p-4 sm:p-6">
        {model.messages.length === 0 && !model.awaitingLead && <Empty><EmptyHeader><EmptyTitle>Comece a conversa</EmptyTitle><EmptyDescription>Envie sua primeira abordagem para conhecer o contexto do lead.</EmptyDescription></EmptyHeader></Empty>}
        {model.messages.map((message) => <MessageScrollerItem key={message.id} messageId={message.id}><SimulationMessage leadName={model.lead?.name} message={message} streaming={model.isStreaming && message.id === "streaming"} /></MessageScrollerItem>)}
      </MessageScrollerContent></MessageScrollerViewport></MessageScroller></MessageScrollerProvider>
    </CardContent>
    <CardFooter>
      <ScrollArea className="max-h-48 **:data-[slot=scroll-area-viewport]:max-h-48" role="region" aria-label="Feedback do treino"><TrainingFeedback model={model} /></ScrollArea>
      <InputGroup controlSize="composer">
        <InputGroupTextarea className="max-h-40 resize-none overflow-y-auto" aria-label="Mensagem ao lead" disabled={inputDisabled} placeholder={placeholder} rows={2} value={model.input} onChange={(event) => model.onInputChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); if (!sendDisabled && !model.isStreaming) model.onSubmit(); } }} />
        <InputGroupAddon align="block-end"><span className="text-xs text-muted-foreground">Ctrl + Enter para enviar</span><InputGroupButton className="ml-auto" size="icon-sm" variant="default" aria-label={model.isStreaming ? "Interromper resposta" : "Enviar mensagem"} disabled={sendDisabled} onClick={model.isStreaming ? model.onCancel : model.onSubmit}>{model.isStreaming ? <Square /> : <ArrowUp />}</InputGroupButton></InputGroupAddon>
      </InputGroup>
      {backAction && <div className="flex w-full">{backAction}</div>}
    </CardFooter>
  </Card>;
}

function SimulationMessage({ leadName, message, streaming }: { leadName?: string; message: ChatMessage; streaming: boolean }) {
  if (!message.content && !streaming) return null;
  const seller = message.role === "user";
  return <Message align={seller ? "end" : "start"}><MessageContent className="gap-1.5"><MessageHeader className="px-0 text-[11px]">{seller ? "Você" : streaming ? `${leadName ?? "Lead virtual"} · respondendo` : leadName ?? "Lead virtual"}</MessageHeader><Bubble size="lg" variant={seller ? "tinted" : "outline"} align={seller ? "end" : "start"}><BubbleContent>{seller ? message.content : message.content ? <MessageResponse>{message.content}</MessageResponse> : <Spinner aria-label="Lead respondendo" />}</BubbleContent></Bubble></MessageContent></Message>;
}

function ConversationActions({ model }: { model: ChatModel }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return <DropdownMenu><DropdownMenuTrigger asChild><Button ref={triggerRef} size="icon-compact" variant="ghost" aria-label="Ações da conversa"><Ellipsis /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuGroup>
    <DropdownMenuItem disabled={model.isBusy} onSelect={() => model.onReview(triggerRef.current ?? undefined)}>Revisar fundamentos</DropdownMenuItem>
    <DropdownMenuItem disabled={model.isBusy} onSelect={model.onSynchronize}>Sincronizar tentativa</DropdownMenuItem>
    <DropdownMenuItem disabled={model.isBusy} onSelect={model.onRestart}><RotateCcw />Reiniciar sessão</DropdownMenuItem>
  </DropdownMenuGroup></DropdownMenuContent></DropdownMenu>;
}

function TrainingFeedback({ model }: { model: ChatModel }) {
  const { streamState } = model;
  if (streamState.status === "error" || streamState.status === "interrupted") return <Alert variant="destructive"><CircleAlert /><AlertTitle>{streamState.status === "interrupted" ? "Envio não confirmado" : "Não foi possível continuar"}</AlertTitle><AlertDescription><p>{streamState.message}</p><Button size="sm" variant="outline" disabled={model.isBusy} onClick={model.onSynchronize}>Sincronizar tentativa</Button></AlertDescription></Alert>;
  return <Alert variant="muted" role={model.isStreaming ? "status" : undefined}><AlertTitle className="text-[10px] uppercase">Feedback do treino</AlertTitle><AlertDescription>{model.isStreaming ? "Lead respondendo…" : model.feedback}</AlertDescription></Alert>;
}
