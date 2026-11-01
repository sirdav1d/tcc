"use client";

import { ArrowRight, Check, Clock3, ListChecks, RotateCcw, Target } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SimulationBriefing } from "@/components/simulation/simulation-briefing";
import { SimulationStageTabs } from "@/components/simulation/simulation-stage-tabs";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { WarmupWorkspace } from "@/components/simulation/warmup-workspace";
import { LEVELS } from "@/constants/levels";
import { COMPANY_CONTEXT_EDIT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { buildLevelCompanyContext, buildLevelCriteria } from "@/helpers/game/level-criteria";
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
  return <div className="flex min-w-0 flex-1 flex-col gap-6">
    <SimulationStageTabs phase={journey.phase} allowed={allowed} disabled={pending} onChange={transition.change} />
    {journey.phase === "briefing" && level.briefing && <SimulationBriefing level={level} criteria={buildLevelCriteria(level.id, companyContext)} companyContext={buildLevelCompanyContext(level.id, companyContext)} notice={!isCompanyContextReady(level, companyContext) && <IcpGateAlert canConfigure={companyContext.canConfigure} />} pending={pending} onAdvance={() => transition.change("warmup")} backAction={backAction} />}
    {journey.phase === "warmup" && <WarmupWorkspace key={journey.currentLevel} journey={journey} onJourneyChanged={onJourneyChanged} disabled={pending} onAdvance={() => transition.change("simulation")} backAction={backAction} allowPractice={canTestAllLevels} />}
    {starter.ready && <ArenaPreflight level={level} journey={journey} pending={pending} canTestAllLevels={canTestAllLevels} companyContext={companyContext} onStart={starter.start} onReview={onReviewFoundations} backAction={backAction} />}
    {(transition.error || starter.error) && <Alert variant="destructive"><AlertDescription>{transition.error || starter.error}</AlertDescription></Alert>}
  </div>;
}

function ArenaPreflight({ level, journey, pending, canTestAllLevels, companyContext, onStart, onReview, backAction }: {
  level: LevelDefinition; journey: UserJourney; pending: boolean; canTestAllLevels: boolean; companyContext: CompanyContextSummary; onStart: () => void; onReview: (origin?: HTMLElement) => void; backAction?: ReactNode;
}) {
  const boss = journey.phase === "boss";
  const permitted = canStartAttempt(level, journey, canTestAllLevels);
  const contextReady = isCompanyContextReady(level, companyContext);
  return <Card variant="simulation-summary">
    <PreflightHeader level={level} boss={boss} permitted={permitted} />
    <SimulationScrollContent label="Orientações da tentativa" className="gap-6">
      <PreflightRules level={level} journey={journey} />
      {!permitted && <Alert><AlertDescription>Conclua as simulações necessárias para liberar uma nova tentativa do desafio.</AlertDescription></Alert>}
      {!contextReady && <IcpGateAlert canConfigure={companyContext.canConfigure} />}
    </SimulationScrollContent>
    <CardFooter className="flex-wrap border-0">
      {backAction}
      <Button variant="ghost" disabled={pending} onClick={(event) => onReview(event.currentTarget)}>Rever fundamentos</Button>
      <Button className="ml-auto" disabled={pending || !permitted || !contextReady} onClick={onStart}>{boss ? "Iniciar desafio" : "Iniciar simulação"}<ArrowRight data-icon="inline-end" /></Button>
    </CardFooter>
  </Card>;
}

function canStartAttempt(level: LevelDefinition, journey: UserJourney, canTestAllLevels: boolean) {
  return journey.phase !== "boss" || canTestAllLevels || (journey.bossFightsUnlocked[level.id] && journey.recoveryWinsNeeded === 0);
}

function PreflightHeader({ level, boss, permitted }: { level: LevelDefinition; boss: boolean; permitted: boolean }) {
  return <CardHeader>
    {boss && permitted && <Badge variant="success" className="text-[11px] uppercase"><Check aria-hidden="true" />Desafio liberado</Badge>}
    <CardTitle><h2 className="text-3xl leading-tight sm:text-4xl">{boss ? level.boss?.title : "Pronto para conversar?"}</h2></CardTitle>
    <CardDescription>{boss ? level.briefing?.expectedBehavior : level.objective}</CardDescription>
  </CardHeader>;
}

function isCompanyContextReady(level: LevelDefinition, companyContext: CompanyContextSummary) {
  return level.id !== 1 || Boolean(companyContext.icpCriteria);
}

function IcpGateAlert({ canConfigure }: { canConfigure: boolean }) {
  return <Alert>
    <AlertDescription>O gestor ainda precisa cadastrar os critérios do ICP em Contexto da empresa para liberar este nível.</AlertDescription>
    {canConfigure && <Button asChild variant="outline" className="mt-3 w-fit"><Link href={COMPANY_CONTEXT_PATH}>{COMPANY_CONTEXT_EDIT_LABEL}</Link></Button>}
  </Alert>;
}

function PreflightRules({ level, journey }: { level: LevelDefinition; journey: UserJourney }) {
  const boss = journey.phase === "boss";
  return <>
    <PreflightGuidance icon={Target} title="Mantenha o foco do nível" description={boss ? level.boss?.successSignal ?? level.focus : level.focus} />
    <Separator />
    <PreflightGuidance icon={boss ? Clock3 : ListChecks} title={boss ? "Acompanhe o tempo" : "Cumpra os critérios"} description={boss
      ? "O desafio tem tempo limite de conversa ativa. O contador aparece no topo do chat e pausa enquanto o lead responde."
      : "Conduza a conversa com perguntas objetivas até cumprir os critérios do nível."} />
    <Separator />
    <PreflightGuidance icon={RotateCcw} title={boss ? "Você pode voltar a tentar" : "Pratique antes do desafio"} description={boss
      ? "Se o desafio terminar sem sucesso, duas vitórias consecutivas em simulações liberam uma nova tentativa."
      : journey.recoveryWinsNeeded > 0 ? `Faltam ${journey.recoveryWinsNeeded} vitórias consecutivas em simulações para liberar uma nova tentativa do desafio.`
        : "Uma simulação concluída com sucesso libera o desafio deste nível."} />
  </>;
}

function PreflightGuidance({ icon: Icon, title, description }: { icon: typeof Target; title: string; description: string }) {
  return <div className="flex items-start gap-3"><Icon className="size-4 shrink-0 text-muted-foreground" /><div className="flex flex-col gap-2"><h3 className="text-sm font-medium">{title}</h3><p className="text-sm leading-6 text-muted-foreground">{description}</p></div></div>;
}
