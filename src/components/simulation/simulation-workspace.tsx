"use client";

import { useImperativeHandle, type Ref } from "react";
import { useWorkspaceAuthority } from "@/hooks/use-workspace-authority";
import dynamic from "next/dynamic";
import { useStartSimulationAttempt } from "@/hooks/use-start-simulation-attempt";
import { SimulationChat, SimulationCrm, SimulationSidebar, SimulationTransitions, SimulationCrmDraftArchive, SimulationJourneyControls } from "@/components/simulation/simulation-workspace-panels";
import { Button } from "@/components/ui/button";
import { WarmupWorkspace } from "@/components/simulation/warmup-workspace";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { LEVELS } from "@/constants/levels";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { useSimulationClock } from "@/hooks/use-simulation-clock";
import { useJourneyTransition } from "@/hooks/use-journey-transition";
import { useLevelZeroReview } from "@/hooks/use-level-zero-review";
import type { UserJourney } from "@/types/domain";
import type { ArchivedCrmDraft, WorkspaceAuthorityHandle } from "@/types/simulation-ui";
import type { AttemptView } from "@/types/simulation";

const LevelZeroWorkspace = dynamic(() => import("@/components/simulation/level-zero-workspace").then((module) => module.LevelZeroWorkspace));

export function SimulationWorkspace({ initialJourney, initialAttempt = null, canTestAllLevels = false }: { initialJourney: UserJourney; initialAttempt?: AttemptView | null; canTestAllLevels?: boolean }) {
  const { activeRef, attempt, journey, drafts, messageDraft, setAttempt, changeJourney, preserveDraft } = useWorkspaceAuthority(initialJourney, initialAttempt);
  return <>
    {attempt ? <ActiveWorkspace ref={activeRef} initialInput={messageDraft} key={attempt.id} journey={journey} attempt={attempt} onJourneyChanged={changeJourney} preserveDraft={preserveDraft} canTestAllLevels={canTestAllLevels} />
      : <StartAttempt journey={journey} onStarted={setAttempt} onJourneyChanged={changeJourney} canTestAllLevels={canTestAllLevels} />}
    <SimulationCrmDraftArchive drafts={drafts} />
  </>;
}

function StartAttempt({ journey, onStarted, onJourneyChanged, canTestAllLevels }: { journey: UserJourney; onStarted: (attempt: AttemptView) => void; onJourneyChanged: (journey: UserJourney) => void; canTestAllLevels: boolean }) {
  const transition = useJourneyTransition(journey, onJourneyChanged, undefined, canTestAllLevels);
  const foundations = useLevelZeroReview();
  const { ready, pending, error, start } = useStartSimulationAttempt(journey, onStarted);
  return <section className="rounded-lg border bg-card p-6">
    <h2 className="font-heading text-xl font-semibold tracking-tight">{LEVELS[journey.currentLevel].title}</h2>
    {canTestAllLevels && <div className="my-4 space-y-3">
      <SimulationJourneyControls model={{ canEditJourney: true, isBusy: pending || transition.pending, levelId: journey.currentLevel, phase: journey.phase,
        onLevelChange: (id, origin) => { if (id === 0) foundations.open(origin); else transition.change("briefing", id); }, onPhaseChange: transition.change }} />
      <Button variant="outline" disabled={pending || transition.pending} onClick={(event) => foundations.open(event.currentTarget)}>Ver Nível 0</Button>
    </div>}
    <p className="my-4">{journey.currentLevel === 0 ? "Abra os fundamentos ou escolha outro nível para testar." : ready ? "Inicie sua tentativa para conversar e preencher o CRM." : "Conclua a preparação do nível antes de iniciar a simulação."}</p>
    {journey.phase === "briefing" && LEVELS[journey.currentLevel].briefing && <SimulationBriefing briefing={LEVELS[journey.currentLevel].briefing!} objective={LEVELS[journey.currentLevel].objective}/>}
    {journey.phase === "warmup" && <WarmupWorkspace key={journey.currentLevel} journey={journey} onJourneyChanged={onJourneyChanged}/>}
    {error && <p role="alert">{error}</p>}
    <SimulationTransitions model={transition} />
    {journey.currentLevel !== 0 && <Button disabled={pending || transition.pending || !ready} onClick={start}>Iniciar simulação</Button>}
    {foundations.isOpen && <LevelZeroWorkspace onComplete={(next) => { onJourneyChanged(next); foundations.close(); }} onExitReview={foundations.close} />}
  </section>;
}

function ActiveWorkspace({ ref, initialInput, journey, attempt, onJourneyChanged, preserveDraft, canTestAllLevels }: { ref: Ref<WorkspaceAuthorityHandle>; initialInput: string; journey: UserJourney; attempt: AttemptView; onJourneyChanged: (journey: UserJourney) => void; preserveDraft: (draft: ArchivedCrmDraft) => void; canTestAllLevels: boolean }) {
  const controller = useSimulationController(journey, attempt, preserveDraft, onJourneyChanged, initialInput);
  useImperativeHandle(ref, () => ({
    read: () => ({ attempt: controller.session.attempt, journey: controller.session.journey, draft: controller.crm.getDraft(), message: controller.session.input }),
    hydrate: controller.receiveAuthority,
  }));
  const { session, crm, stream } = controller;
  const transition = useJourneyTransition(session.journey, (next) => { session.setJourney(next); onJourneyChanged(next); }, controller.prepareDeparture, canTestAllLevels);
  const foundations = useLevelZeroReview();
  const level = LEVELS[session.attempt.levelId];
  const isStreaming = stream.streamState.status === "streaming";
  const clock = useSimulationClock(
    session.attempt,
    controller.synchronize,
    controller.pending || isStreaming
  );
  const isBusy = controller.pending || isStreaming || transition.pending;
  const bossLocked = session.attempt.status !== "active";
  return <div className={level.crmRequired ? "grid min-w-0 items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)_340px]" : "grid min-w-0 items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)]"}>
    <SimulationSidebar model={{ bossLocked, canEditJourney: canTestAllLevels, isBusy, journey: session.journey, level, levelId: session.attempt.levelId,
      patience: clock.patience, phase: session.attempt.phase, onLevelChange: (id, origin) => {
        if (isBusy) return;
        if (id === 0) foundations.open(origin); else if (canTestAllLevels) transition.change("briefing", id);
      }, onPhaseChange: (phase) => { if (canTestAllLevels && !isBusy) transition.change(phase); } }} />
    <SimulationChat model={{ bossLocked, feedback: session.feedback, input: session.input, isBusy, isStreaming, level,
      messages: session.messages, phase: session.attempt.phase, streamState: stream.streamState,
      onCancel: stream.cancel, onInputChange: session.setInput, onSubmit: controller.submitMessage }} />
    {level.crmRequired && <SimulationCrm model={{ crm: crm.crm, level, levelId: session.attempt.levelId, phase: session.attempt.phase,
      pending: crm.pending, saving: crm.saving, error: crm.error, conflicts: crm.conflicts, disabled: session.attempt.status !== "active", restartDisabled: isBusy,
      onResolveConflict: crm.resolveConflict, onRetry: () => { void crm.flush().catch(() => undefined); },
      onFieldBlur: () => { void crm.flush().catch(() => undefined); }, onFieldChange: crm.updateField, onRestart: controller.restart }} />}
    <SimulationTransitions model={{ ...transition, pending: isBusy }} />
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={isBusy} onClick={controller.synchronize}>Sincronizar tentativa</Button>
      {!level.crmRequired && <Button variant="outline" disabled={isBusy} onClick={controller.restart}>Reiniciar sessão</Button>}
    </div>
    {foundations.isOpen && <LevelZeroWorkspace onComplete={foundations.close} onExitReview={foundations.close} />}
  </div>;
}
