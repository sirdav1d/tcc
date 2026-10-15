"use client";

import { useId, useState } from "react";
import { ArrowUp, ClipboardList, RotateCcw, Square, Swords } from "lucide-react";
import { MessageResponse } from "@/components/ai-elements/message";
import { PatienceBar } from "@/components/simulation/patience-bar";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { getPhaseLabel, LEVELS } from "@/helpers/game/levels";
import type {
  CrmState,
  GameLevelId,
  GamePhase,
  LevelDefinition,
  UserJourney,
} from "@/types/domain";
import type { ChatMessage, StreamState } from "@/types/simulation-ui";

type SidebarModel = {
  bossLocked: boolean;
  canEditJourney: boolean;
  isBusy: boolean;
  journey: UserJourney;
  level: LevelDefinition;
  levelId: GameLevelId;
  patience: number;
  phase: GamePhase;
  onLevelChange: (levelId: GameLevelId) => void;
  onPhaseChange: (phase: GamePhase) => void;
};

export function SimulationSidebar({ model }: { model: SidebarModel }) {
  return (
    <aside className="min-w-0 rounded-lg border bg-card p-5">
      <div className="mb-5">
        <p className="text-sm text-muted-foreground">
          {model.phase === "boss" ? "Boss fight" : "Lead virtual"}
        </p>
        <p className="font-heading font-semibold">
          {model.phase === "boss"
            ? model.level.boss?.title ?? model.level.title
            : getPhaseLabel(model.phase)}
        </p>
      </div>
      {model.phase === "simulation" || model.phase === "boss" ? <PatienceBar value={model.patience} /> : null}

      <div className="mt-6 grid gap-3">
        {model.canEditJourney ? (
          <EditableJourneyControls model={model} />
        ) : (
          <ReadonlyJourneyControls model={model} />
        )}
      </div>

      {model.bossLocked ? (
        <div className="mt-5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
          Boss bloqueado. Vença {model.journey.recoveryWinsNeeded} simulações para
          provar consistência antes de tentar novamente.
        </div>
      ) : null}
    </aside>
  );
}

function EditableJourneyControls({ model }: { model: SidebarModel }) {
  const id = useId();

  return (
    <>
      <div className="grid gap-2 text-sm font-medium">
        <label htmlFor={`${id}-level`}>Nível</label>
        <Select
          disabled={model.isBusy}
          onValueChange={(value) => model.onLevelChange(Number(value) as GameLevelId)}
          value={String(model.levelId)}
        >
          <SelectTrigger className="w-full" id={`${id}-level`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectGroup>
              {Object.values(LEVELS)
                .filter((item) => item.id > 0)
                .map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.title}
                  </SelectItem>
                ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2 text-sm font-medium">
        <label htmlFor={`${id}-phase`}>Fase</label>
        <Select
          disabled={model.isBusy}
          onValueChange={(value) => model.onPhaseChange(value as GamePhase)}
          value={model.phase}
        >
          <SelectTrigger className="w-full" id={`${id}-phase`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectGroup>
              <SelectItem value="briefing">Briefing</SelectItem>
              <SelectItem value="warmup">Aquecimento</SelectItem>
              <SelectItem value="simulation">Simulação</SelectItem>
              <SelectItem value="boss">Boss fight</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    </>
  );
}

function ReadonlyJourneyControls({ model }: { model: SidebarModel }) {
  return (
    <>
      <div className="grid gap-2 text-sm font-medium">
        <span>Nível</span>
        <div className="min-h-10 rounded-md border bg-muted px-3 py-2 text-sm font-semibold">
          {model.level.title}
        </div>
      </div>
      <div className="grid gap-2 text-sm font-medium">
        <span>Fase</span>
        <div className="min-h-10 rounded-md border bg-muted px-3 py-2 text-sm font-semibold">
          {getPhaseLabel(model.phase)}
        </div>
      </div>
      <JourneyPhaseActions model={model} />
    </>
  );
}

function JourneyPhaseActions({ model }: { model: SidebarModel }) {
  const next = model.phase === "briefing" ? "warmup" : model.phase === "warmup" ? "simulation" : "boss";
  const label = next === "warmup" ? "Iniciar aquecimento" : next === "simulation" ? "Iniciar simulação" : "Enfrentar boss";
  return <>
    {model.phase !== "boss" ? <Button disabled={model.isBusy || (next === "boss" && !model.journey.bossFightsUnlocked[model.levelId])} onClick={() => model.onPhaseChange(next)} type="button">{label}</Button> : null}
    {model.phase !== "briefing" ? <Button disabled={model.isBusy} onClick={() => model.onPhaseChange("briefing")} type="button" variant="ghost">Revisar briefing</Button> : null}
  </>;
}

function GuidedWarmup({ level }: { level: LevelDefinition }) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  return <div className="grid gap-5">
    {level.warmup.map((exercise, index) => <label className="grid gap-2 text-sm font-medium" key={exercise}>
      {exercise}
      <Textarea onChange={(event) => setAnswers((current) => ({ ...current, [index]: event.target.value }))} value={answers[index] ?? ""} />
    </label>)}
    <p className="text-sm text-muted-foreground">{level.briefing?.expectedBehavior}</p>
  </div>;
}

type ChatModel = {
  bossLocked: boolean;
  feedback: string;
  input: string;
  isBusy: boolean;
  isStreaming: boolean;
  level: LevelDefinition;
  messages: ChatMessage[];
  phase: GamePhase;
  streamState: StreamState;
  onCancel: () => void;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
};

export function SimulationChat({ model }: { model: ChatModel }) {
  const sendDisabled = (!model.isStreaming && !model.input.trim()) || model.bossLocked;

  return (
    <section className="flex min-h-[680px] min-w-0 flex-col rounded-lg border bg-card">
      <div className="border-b p-5">
        <p className="text-sm text-muted-foreground">{model.level.focus}</p>
        <h2 className="font-heading text-xl font-semibold tracking-tight">{model.level.title}</h2>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {model.phase === "briefing" && model.level.briefing ? (
          <SimulationBriefing
            briefing={model.level.briefing}
            objective={model.level.objective}
          />
        ) : null}
        {model.phase === "warmup" ? <GuidedWarmup key={model.level.id} level={model.level} /> : null}
        {model.phase !== "warmup" && model.messages.map((message) => (
          <ChatMessageBubble key={message.id} message={message} />
        ))}
      </div>
      {model.phase === "simulation" || model.phase === "boss" ? <div className="border-t p-4">
        <div className="mb-3 rounded-md bg-muted p-3 text-sm">{model.feedback}</div>
        <StreamFeedback state={model.streamState} />
        <div className="flex gap-2">
          <Textarea
            className="min-w-0 flex-1"
            disabled={model.isBusy || model.bossLocked}
            onChange={(event) => model.onInputChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                model.onSubmit();
              }
            }}
            placeholder="Digite a próxima abordagem do SDR"
            value={model.input}
          />
          <Button
            aria-label={model.isStreaming ? "Interromper resposta" : "Enviar mensagem"}
            className="size-16"
            disabled={sendDisabled}
            onClick={model.isStreaming ? model.onCancel : model.onSubmit}
            type="button"
            variant={model.isStreaming ? "outline" : "default"}
          >
            {model.isStreaming ? (
              <Square className="size-5" />
            ) : (
              <ArrowUp className="size-5" />
            )}
          </Button>
        </div>
      </div> : null}
    </section>
  );
}

function ChatMessageBubble({ message }: { message: ChatMessage }) {
  const className =
    message.role === "user"
      ? "ml-auto max-w-[78%] rounded-md bg-primary p-3 text-sm text-primary-foreground [overflow-wrap:anywhere]"
      : "max-w-[82%] rounded-md bg-background p-3 text-sm [overflow-wrap:anywhere]";

  return (
    <div className={className}>
      {message.role === "assistant" ? (
        <MessageResponse>{message.content}</MessageResponse>
      ) : (
        message.content
      )}
    </div>
  );
}

function StreamFeedback({ state }: { state: StreamState }) {
  if (state.status === "idle") {
    return null;
  }

  const className =
    state.status === "streaming"
      ? "mb-3 rounded-md border bg-background p-3 text-sm text-muted-foreground"
      : "mb-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm";

  return <div className={className}>{state.message}</div>;
}

type CrmModel = {
  crm: CrmState;
  level: LevelDefinition;
  levelId: GameLevelId;
  phase: GamePhase;
  onFieldBlur: (field: keyof CrmState, value: string) => void;
  onFieldChange: (field: keyof CrmState, value: string) => void;
  onRestart: () => void;
};

export function SimulationCrm({ model }: { model: CrmModel }) {
  return (
    <aside className="min-w-0 rounded-lg border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <ClipboardList className="size-5 text-muted-foreground" />
        <h2 className="font-heading font-semibold">CRM simulado</h2>
      </div>
      <div className="grid gap-3">
        {Object.entries(model.crm).map(([key, value]) => {
          const field = key as keyof CrmState;

          return (
            <label className="grid gap-1 text-sm font-medium" key={key}>
              {getCrmFieldLabel(key)}
              <Input
                onBlur={(event) => model.onFieldBlur(field, event.target.value)}
                onChange={(event) => model.onFieldChange(field, event.target.value)}
                type={key === "scheduledAt" ? "datetime-local" : "text"}
                value={value}
              />
            </label>
          );
        })}
      </div>
      <div className="mt-5 rounded-md border bg-background p-3 text-sm text-muted-foreground">
        {model.levelId === 5
          ? "Nível 5 exige agenda com closer e CRM completo para sustentar a passagem de bastão."
          : "Níveis 4 e 5 avaliam CRM em paralelo ao chat para medir execução multitarefa."}
      </div>
      <Button
        className="mt-3 w-full"
        onClick={model.onRestart}
        type="button"
        variant="outline"
      >
        <RotateCcw className="size-4" />
        Reiniciar sessão
      </Button>
      {model.phase === "boss" ? (
        <div className="mt-3 flex items-start gap-2 rounded-md bg-secondary p-3 text-sm">
          <Swords className="mt-0.5 size-4" />
          {model.level.boss?.failureTrap}
        </div>
      ) : null}
    </aside>
  );
}
