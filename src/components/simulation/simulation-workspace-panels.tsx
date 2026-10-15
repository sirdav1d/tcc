"use client";

import { useId, useRef } from "react";
import { ArrowUp, ClipboardList, RotateCcw, Square, Swords } from "lucide-react";
import { AiQuotaDetails } from "@/components/ai-usage/quota-details";
import { MessageResponse } from "@/components/ai-elements/message";
import { PatienceBar } from "@/components/simulation/patience-bar";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { LEVELS } from "@/constants/levels";
import { getPhaseLabel } from "@/helpers/game/levels";
import type {
  CrmState,
  GameLevelId,
  GamePhase,
  LevelDefinition,
  UserJourney,
} from "@/types/domain";
import type { ArchivedCrmDraft, ChatMessage, StreamState } from "@/types/simulation-ui";

type SidebarModel = {
  bossLocked: boolean;
  canEditJourney: boolean;
  isBusy: boolean;
  journey: UserJourney;
  level: LevelDefinition;
  levelId: GameLevelId;
  patience: number;
  phase: GamePhase;
  onLevelChange: (levelId: GameLevelId, origin?: HTMLElement) => void;
  onPhaseChange: (phase: GamePhase) => void;
};

export function SimulationSidebar({ model }: { model: SidebarModel }) {
  return (
    <aside className="min-w-0 rounded-lg border bg-card p-5">
      <div className="mb-5">
        <p className="text-sm text-muted-foreground">{model.phase === "boss" ? "Boss fight" : "Lead virtual"}</p>
        <p className="font-heading font-semibold">{model.phase === "boss" ? model.level.boss?.title ?? model.level.title : getPhaseLabel(model.phase)}</p>
      </div>
      <PatienceBar value={model.patience} />

      <div className="mt-6">
        <SimulationJourneyControls model={model} />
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

type JourneyControlsModel = Pick<SidebarModel, "canEditJourney" | "isBusy" | "levelId" | "phase" | "onLevelChange" | "onPhaseChange">;

export function SimulationJourneyControls({ model }: { model: JourneyControlsModel }) {
  return (
      <div className="grid gap-3" role="group" aria-label={model.canEditJourney ? "Controles de administrador" : "Nível e fase atuais"}>
        {model.canEditJourney && <p className="text-sm text-muted-foreground">Modo administrador: escolha qualquer nível e fase para testar. A troca encerra a tentativa atual.</p>}
        <JourneyLevelSelector model={model} />
        {model.canEditJourney ? (
          <EditableJourneyControls model={model} />
        ) : (
          <ReadonlyJourneyControls model={model} />
        )}
      </div>

  );
}

function JourneyLevelSelector({ model }: { model: JourneyControlsModel }) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid gap-2 text-sm font-medium">
      <label htmlFor={`${id}-level`}>Nível</label>
      <Select disabled={model.isBusy} onValueChange={(value) => model.onLevelChange(Number(value) as GameLevelId, triggerRef.current ?? undefined)} value={String(model.levelId)}>
        <SelectTrigger className="w-full" id={`${id}-level`} ref={triggerRef}><SelectValue /></SelectTrigger>
        <SelectContent position="popper">
          <SelectGroup>
            {Object.values(LEVELS)
              .filter((item) => model.canEditJourney || item.id === 0 || item.id === model.levelId)
              .map((item) => <SelectItem key={item.id} value={String(item.id)}>{item.title}</SelectItem>)}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}

function EditableJourneyControls({ model }: { model: JourneyControlsModel }) {
  const id = useId();
  return (
    <div className="grid gap-2 text-sm font-medium">
      <label htmlFor={`${id}-phase`}>Fase</label>
      <Select disabled={model.isBusy || model.levelId === 0} onValueChange={(value) => model.onPhaseChange(value as GamePhase)} value={model.phase}>
        <SelectTrigger className="w-full" id={`${id}-phase`}><SelectValue /></SelectTrigger>
        <SelectContent position="popper"><SelectGroup>
          <SelectItem value="briefing">Briefing</SelectItem>
          <SelectItem value="warmup">Aquecimento</SelectItem>
          <SelectItem value="simulation">Simulação</SelectItem>
          <SelectItem value="boss">Boss fight</SelectItem>
        </SelectGroup></SelectContent>
      </Select>
    </div>
  );
}

function ReadonlyJourneyControls({ model }: { model: JourneyControlsModel }) {
  return (
    <div className="grid gap-2 text-sm font-medium">
      <span>Fase</span>
      <div className="min-h-10 rounded-md border bg-muted px-3 py-2 text-sm font-semibold">
        {getPhaseLabel(model.phase)}
      </div>
    </div>
  );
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
  const sendDisabled =
    (!model.isStreaming && (!model.input.trim() || model.isBusy)) || model.bossLocked;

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
        {model.messages.map((message) => (
          <ChatMessageBubble key={message.id} message={message} />
        ))}
      </div>
      <div className="border-t p-4">
        <div className="mb-3 rounded-md bg-muted p-3 text-sm">{model.feedback}</div>
        <StreamFeedback state={model.streamState} />
        <div className="flex gap-2">
          <Textarea
            aria-label="Mensagem ao lead"
            className="min-h-16 min-w-0 flex-1"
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
            className="size-16 shrink-0"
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
      </div>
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

  return (
    <div className={className} role={state.status === "streaming" ? "status" : "alert"}>
      <p>{state.message}</p>
      {state.aiUsage ? <AiQuotaDetails usage={state.aiUsage} /> : null}
    </div>
  );
}

type CrmModel = {
  crm: CrmState;
  level: LevelDefinition;
  levelId: GameLevelId;
  phase: GamePhase;
  pending: boolean;
  error: string | null;
  conflicts: Array<keyof CrmState>;
  saving: boolean;
  disabled: boolean;
  restartDisabled: boolean;
  onRetry: () => void;
  onResolveConflict: (field: keyof CrmState, choice: "local" | "server") => void;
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
                disabled={model.disabled}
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
      <div aria-live="polite" className="mt-4 text-sm text-muted-foreground" role={model.error ? "alert" : "status"}>
        {model.error ?? (model.pending ? (model.disabled ? "Tentativa encerrada. Seu rascunho será preservado ao continuar." : "CRM aguardando confirmação.") : "CRM salvo.")}
      </div>
      {model.error && !model.disabled && <Button variant="outline" onClick={model.onRetry}>Tentar salvar CRM novamente</Button>}
      {model.conflicts.map((field) => <div className="mt-3 grid gap-2" key={field} role="group" aria-label={`Resolver ${getCrmFieldLabel(field)}`}>
        <Button className="h-auto min-h-11 whitespace-normal" disabled={model.saving} variant="outline" onClick={() => model.onResolveConflict(field, "local")}>Manter meu valor de {getCrmFieldLabel(field)}</Button>
        <Button className="h-auto min-h-11 whitespace-normal" disabled={model.saving} variant="outline" onClick={() => model.onResolveConflict(field, "server")}>Usar valor salvo de {getCrmFieldLabel(field)}</Button>
      </div>)}
      <Button
        disabled={model.restartDisabled}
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

export function SimulationTransitions({ model }: { model: { allowed: GamePhase[]; pending: boolean; error: string | null; change: (phase: GamePhase) => void } }) {
  return <div className="grid gap-2">
    {model.allowed.map((phase) => <Button key={phase} variant="outline" disabled={model.pending} onClick={() => model.change(phase)}>Ir para {getPhaseLabel(phase)}</Button>)}
    {model.error && <p role="alert">{model.error}</p>}
  </div>;
}

export function SimulationCrmDraftArchive({ drafts }: { drafts: ArchivedCrmDraft[] }) {
  if (!drafts.length) return null;
  return <section className="mt-4 rounded-lg border bg-card p-4 [overflow-wrap:anywhere]" aria-label="Rascunhos de CRM preservados">
    <h2 className="font-semibold">Rascunhos de CRM preservados</h2>
    <p>Estas edições não foram salvas porque a tentativa terminou. Você pode consultá-las enquanto continua nesta página.</p>
    {drafts.map((draft) => <dl key={draft.sessionId}>{Object.entries(draft.fields).map(([field, value]) =>
      <div key={field}><dt>{getCrmFieldLabel(field)}</dt><dd>{value}</dd></div>)}</dl>)}
  </section>;
}
