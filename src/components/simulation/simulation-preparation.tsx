"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { SimulationPreflight } from "@/components/simulation/simulation-preflight";
import { SimulationStageTabs } from "@/components/simulation/simulation-stage-tabs";
import { WarmupWorkspace } from "@/components/simulation/warmup-workspace";
import { LEVELS } from "@/constants/levels";
import { COMPANY_CONTEXT_EDIT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { buildLevelCompanyContext, buildLevelCriteria, buildLevelOneFit } from "@/helpers/game/level-criteria";
import { useJourneyTransition } from "@/hooks/use-journey-transition";
import { useStartSimulationAttempt } from "@/hooks/use-start-simulation-attempt";
import type { CompanyContextSummary, GamePhase, LevelDefinition, UserJourney } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";

export function SimulationPreparation({ journey, onStarted, onJourneyChanged, canTestAllLevels, onReviewFoundations, backAction, companyContext }: {
  journey: UserJourney;
  onStarted: (attempt: AttemptView) => void;
  onJourneyChanged: (journey: UserJourney) => void;
  canTestAllLevels: boolean;
  onReviewFoundations: (origin?: HTMLElement) => void;
  backAction?: ReactNode;
  companyContext: CompanyContextSummary;
}) {
  const transition = useJourneyTransition(journey, onJourneyChanged, undefined, canTestAllLevels);
  const starter = useStartSimulationAttempt(journey, onStarted);
  const pending = transition.pending || starter.pending;
  if (journey.currentLevel === 0) return null;
  const level = LEVELS[journey.currentLevel];
  const allowed: GamePhase[] = canTestAllLevels ? ["briefing", "warmup", "simulation", "boss"] : transition.allowed;
  const notice = !isCompanyContextReady(level, companyContext) && <IcpGateAlert canConfigure={companyContext.canConfigure} />;
  return <div className="flex min-w-0 flex-1 flex-col gap-6">
    <SimulationStageTabs phase={journey.phase} allowed={allowed} disabled={pending} onChange={transition.change} />
    {journey.phase === "briefing" && level.briefing && <SimulationBriefing level={level} criteria={level.id === 1 ? [] : buildLevelCriteria(level.id)} fit={level.id === 1 ? buildLevelOneFit(companyContext.icpCriteria) : null} companyContext={buildLevelCompanyContext(level.id, companyContext)} notice={notice} pending={pending} onAdvance={() => transition.change("warmup")} backAction={backAction} />}
    {journey.phase === "warmup" && <WarmupWorkspace key={journey.currentLevel} journey={journey} onJourneyChanged={onJourneyChanged} disabled={pending} onAdvance={() => transition.change("simulation")} backAction={backAction} allowPractice={canTestAllLevels} />}
    {starter.ready && <SimulationPreflight level={level} journey={journey} notice={notice} permitted={canStartAttempt(level, journey, canTestAllLevels)} pending={pending} onStart={starter.start} onReview={onReviewFoundations} backAction={backAction} />}
    {(transition.error || starter.error) && <Alert variant="destructive"><AlertDescription>{transition.error || starter.error}</AlertDescription></Alert>}
  </div>;
}

function canStartAttempt(level: LevelDefinition, journey: UserJourney, canTestAllLevels: boolean) {
  return journey.phase !== "boss" || canTestAllLevels || (journey.bossFightsUnlocked[level.id] && journey.recoveryWinsNeeded === 0);
}

function isCompanyContextReady(level: LevelDefinition, companyContext: CompanyContextSummary) {
  return level.id !== 1 || Boolean(companyContext.icpCriteria);
}

function IcpGateAlert({ canConfigure }: { canConfigure: boolean }) {
  return <Alert>
    <AlertDescription>Para liberar este nível, o gestor precisa cadastrar os critérios de cliente ideal (ICP) em Contexto da empresa.</AlertDescription>
    {canConfigure && <Button asChild variant="outline" className="mt-3 w-fit"><Link href={COMPANY_CONTEXT_PATH}>{COMPANY_CONTEXT_EDIT_LABEL}</Link></Button>}
  </Alert>;
}
