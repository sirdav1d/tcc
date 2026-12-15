"use client";

import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { BookOpen, CircleAlert } from "lucide-react";
import { SimulationChat } from "@/components/simulation/simulation-chat";
import { SimulationCrm } from "@/components/simulation/simulation-crm";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { SimulationStageTabs } from "@/components/simulation/simulation-stage-tabs";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEVELS } from "@/constants/levels";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { useSimulationClock } from "@/hooks/use-simulation-clock";
import { useJourneyTransition } from "@/hooks/use-journey-transition";
import { needsLeadOpening } from "@/helpers/game/scenarios";
import { getSimulationOutcome } from "@/helpers/simulation/outcome";
import type { GamePhase, LevelDefinition, UserJourney } from "@/types/domain";
import type { ArchivedCrmDraft, WorkspaceAuthorityHandle } from "@/types/simulation-ui";
import type { AttemptView } from "@/types/simulation";

type ActiveWorkspaceProps = {
  ref: Ref<WorkspaceAuthorityHandle>; initialInput: string; journey: UserJourney; attempt: AttemptView;
  onJourneyChanged: (journey: UserJourney) => void; preserveDraft: (draft: ArchivedCrmDraft) => void;
  canTestAllLevels: boolean; onReviewFoundations: (origin?: HTMLElement) => void; onLeaveAttempt: () => void;
  backAction?: ReactNode;
};

export function ActiveWorkspace({ ref, ...props }: ActiveWorkspaceProps) {
  const controller = useSimulationController(props.journey, props.attempt, props.preserveDraft, props.onJourneyChanged, props.initialInput);
  const transition = useJourneyTransition(controller.session.journey, (next) => { controller.session.setJourney(next); props.onJourneyChanged(next); }, controller.prepareDeparture, props.canTestAllLevels);
  const isBusy = controller.pending || controller.stream.streamState.status === "streaming" || transition.pending;
  useImperativeHandle(ref, () => ({ read: () => ({ attempt: controller.session.attempt, journey: controller.session.journey, draft: controller.crm.getDraft(), message: controller.session.input }), hydrate: controller.receiveAuthority, prepareDeparture: controller.prepareDeparture, isBusy: () => isBusy }));
  const clock = useSimulationClock(controller.session.attempt, controller.synchronize, isBusy);
  return <ActiveArena controller={controller} transition={transition} remainingMs={clock.remainingMs} isBusy={isBusy} canTestAllLevels={props.canTestAllLevels} onReview={props.onReviewFoundations} onLeave={props.onLeaveAttempt} backAction={props.backAction} />;
}

type ArenaProps = {
  controller: ReturnType<typeof useSimulationController>; transition: ReturnType<typeof useJourneyTransition>;
  remainingMs: number | null; isBusy: boolean; canTestAllLevels: boolean; onReview: (origin?: HTMLElement) => void; onLeave: () => void;
  backAction?: ReactNode;
};

function ActiveArena({ controller, transition, remainingMs, isBusy, canTestAllLevels, onReview, onLeave, backAction }: ArenaProps) {
  const { session, crm, stream } = controller;
  const [dismissedResult, setDismissedResult] = useState("");
  const [departureError, setDepartureError] = useState("");
  const leaving = useRef(false);
  const level = LEVELS[session.attempt.levelId];
  const outcome = getSimulationOutcome(session.attempt, session.journey);
  const resultKey = `${session.attempt.id}:${session.attempt.stateVersion}`;
  const showResult = Boolean(outcome) && dismissedResult !== resultKey;
  const navigationLocked = isBusy || session.attempt.status !== "active";
  async function continueFromResult() {
    if (isBusy || leaving.current) return;
    if (outcome?.bossUnlocked) { transition.change("boss"); return; }
    await leaveAttempt();
  }
  async function leaveAttempt() {
    if (isBusy || leaving.current) return;
    leaving.current = true;
    try { await controller.prepareDeparture(); onLeave(); }
    catch { setDepartureError("Não foi possível continuar. Seu rascunho foi preservado."); }
    finally { leaving.current = false; }
  }
  async function restart() {
    if (session.journey.currentLevel !== session.attempt.levelId || session.journey.phase !== session.attempt.phase) await leaveAttempt();
    else await controller.restart();
  }
  const awaitingLead = needsLeadOpening(session.attempt);
  const chat = <SimulationChat backAction={backAction} model={{ bossLocked: session.attempt.status !== "active", feedback: session.feedback, input: session.input, isBusy, isStreaming: stream.streamState.status === "streaming", level, messages: session.messages, awaitingLead, lead: controller.lead, remainingMs, phase: session.attempt.phase, streamState: stream.streamState, onCancel: stream.cancel, onInputChange: session.setInput, onSubmit: controller.submitMessage, onSynchronize: controller.synchronize, onRestart: restart, onReview }} />;
  const crmPanel = <SimulationCrm model={{ crm: crm.crm, pending: crm.pending, saving: crm.saving, error: crm.error, conflicts: crm.conflicts, disabled: session.attempt.status !== "active", onResolveConflict: crm.resolveConflict, onRetry: () => { void crm.flush().catch(() => undefined); }, onFieldBlur: () => { void crm.flush().catch(() => undefined); }, onFieldChange: crm.updateField }} />;
  return <>
    <SimulationStageTabs phase={session.attempt.phase} allowed={canTestAllLevels ? ["briefing", "warmup", "simulation", "boss"] : transition.allowed} disabled={navigationLocked} onChange={(phase) => transition.change(phase)} />
    {transition.error && <Alert variant="destructive"><AlertDescription>{transition.error}</AlertDescription></Alert>}
    {departureError && <Alert variant="destructive"><AlertDescription>{departureError}</AlertDescription></Alert>}
    {showResult ? <SimulationResult attempt={session.attempt} journey={session.journey} feedback={session.feedback} pending={isBusy} onContinue={continueFromResult} onRestart={restart} onViewConversation={() => setDismissedResult(resultKey)} onReviewFoundations={onReview} backAction={backAction} /> : <>
      {outcome && <Button onClick={() => setDismissedResult("")} variant="outline">Ver resultado da tentativa</Button>}
      <ArenaPanels chat={chat} crm={crmPanel} level={level} phase={session.attempt.phase} onReview={onReview} />
    </>}
  </>;
}

function ArenaPanels({ chat, crm, level, phase, onReview }: { chat: React.ReactNode; crm: React.ReactNode; level: LevelDefinition; phase: GamePhase; onReview: (origin?: HTMLElement) => void }) {
  if (!level.crmRequired) return <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">{chat}<ConversationSupport level={level} phase={phase} onReview={onReview} /></div>;
  return <Tabs defaultValue="conversation" className="min-w-0 gap-4">
    <TabsList variant="segmented" className="lg:hidden" aria-label="Área da tentativa"><TabsTrigger value="conversation">Conversa</TabsTrigger><TabsTrigger value="crm">CRM</TabsTrigger></TabsList>
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <TabsContent forceMount value="conversation" className="data-[state=inactive]:hidden lg:data-[state=inactive]:block">{chat}</TabsContent>
      <TabsContent forceMount value="crm" className="data-[state=inactive]:hidden lg:data-[state=inactive]:block">{crm}</TabsContent>
    </div>
  </Tabs>;
}

function ConversationSupport({ level, phase, onReview }: { level: LevelDefinition; phase: GamePhase; onReview: (origin?: HTMLElement) => void }) {
  return <Card variant="lesson" className="h-auto lg:h-(--simulation-panel-height)"><CardHeader><CardTitle><h3 className="text-lg">Nesta conversa</h3></CardTitle><CardDescription>{level.objective}</CardDescription></CardHeader><SimulationScrollContent label="Apoio à conversa" className="gap-6"><ol className="flex flex-col gap-6">{level.warmup.map((objective, index) => <li className="flex items-start gap-2.5 text-sm leading-6" key={objective}><span className="text-xs text-muted-foreground">0{index + 1}</span>{objective}</li>)}</ol>{phase === "boss" && <Alert><CircleAlert /><AlertDescription>O desafio tem tempo ativo limitado. O relógio pausa enquanto o lead responde. Mantenha a conversa objetiva.</AlertDescription></Alert>}</SimulationScrollContent><CardFooter className="flex-col gap-3 border-0"><Button variant="outline" className="w-full" onClick={(event) => onReview(event.currentTarget)}><BookOpen data-icon="inline-start" />Revisar fundamentos</Button><p className="text-[11px] text-muted-foreground">Consulte os fundamentos sem sair da sua tentativa.</p></CardFooter></Card>;
}
