"use client";

import dynamic from "next/dynamic";
import { ArrowLeft } from "lucide-react";
import { useWorkspaceAuthority } from "@/hooks/use-workspace-authority";
import { useLevelZeroReview } from "@/hooks/use-level-zero-review";
import { useManagerModuleNavigation } from "@/hooks/use-manager-module-navigation";
import { useManagerBreadcrumbDetail } from "@/hooks/use-manager-breadcrumb-detail";
import { PageHeading } from "@/components/layout/page-heading";
import { SimulationCrmDraftArchive } from "@/components/simulation/simulation-workspace-panels";
import { ActiveWorkspace } from "@/components/simulation/simulation-active-workspace";
import { FoundationsDrawer } from "@/components/simulation/foundations-drawer";
import { SimulationPreparation } from "@/components/simulation/simulation-preparation";
import { ManagerSimulatorEntry } from "@/components/simulation/manager-simulator-entry";
import { Button } from "@/components/ui/button";
import { LEVELS } from "@/constants/levels";
import { LEAD_OPENED_LEVELS } from "@/constants/game";
import { cn } from "@/lib/utils";
import type { CompanyContextSummary, GameLevelId, UserJourney } from "@/types/domain";
import type { AttemptView, LevelOneSeller } from "@/types/simulation";

const LevelZeroWorkspace = dynamic(() => import("@/components/simulation/level-zero-workspace").then((module) => module.LevelZeroWorkspace));

export function SimulationWorkspace({ initialJourney, initialAttempt = null, canTestAllLevels = false, companyContext, seller }: { initialJourney: UserJourney; initialAttempt?: AttemptView | null; canTestAllLevels?: boolean; companyContext: CompanyContextSummary; seller?: LevelOneSeller }) {
  const { activeRef, attempt, journey, drafts, messageDraft, setAttempt, changeJourney, preserveDraft } = useWorkspaceAuthority(initialJourney, initialAttempt);
  const foundations = useLevelZeroReview();
  const foundationsDrawer = useLevelZeroReview();
  const modules = useManagerModuleNavigation(journey, activeRef, changeJourney);
  const showingFoundationsPage = canTestAllLevels && foundations.isOpen;
  const showingCatalog = canTestAllLevels && modules.isCatalogOpen && !showingFoundationsPage;
  const workspaceHidden = showingFoundationsPage || showingCatalog;
  const visibleLevel = showingFoundationsPage ? 0 : attempt?.levelId ?? journey.currentLevel;
  useManagerBreadcrumbDetail(canTestAllLevels && !showingCatalog ? `Nível ${visibleLevel}` : null, () => {
    if (showingFoundationsPage) foundations.close();
    if (!modules.isCatalogOpen) modules.openCatalog();
  });
  function openModule(level: GameLevelId, origin: HTMLElement) {
    if (level === 0) foundations.open(origin);
    else modules.openModule(level, origin);
  }
  function advanceToLevelOne(origin: HTMLElement) {
    modules.openModule(1, origin, foundations.close);
  }
  const backAction = canTestAllLevels ? <Button variant="link" onClick={modules.openCatalog}><ArrowLeft data-icon="inline-start" />Voltar aos módulos</Button> : undefined;
  return <>
    {canTestAllLevels && <div hidden={!showingCatalog} className={cn("flex min-w-0 flex-1 flex-col", !showingCatalog && "hidden")}>
      <ManagerSimulatorEntry pending={modules.pending} error={modules.error} openingLevel={modules.openingLevel} onOpenModule={openModule} />
    </div>}
    <div hidden={workspaceHidden} className={cn("flex w-full min-w-0 flex-1 flex-col gap-6", workspaceHidden && "hidden")}>
      <PageHeading title={journey.currentLevel === 0 ? "Simulador" : LEVELS[attempt?.levelId ?? journey.currentLevel].title.replace(":", " ·")} />
      {attempt ? <ActiveWorkspace ref={activeRef} initialInput={LEAD_OPENED_LEVELS.has(attempt.levelId) ? "" : messageDraft} key={attempt.id} journey={journey} attempt={attempt} onJourneyChanged={changeJourney} preserveDraft={preserveDraft} canTestAllLevels={canTestAllLevels} onReviewFoundations={foundationsDrawer.open} onLeaveAttempt={() => setAttempt(null)} backAction={backAction} seller={seller} icpCriteria={companyContext.icpCriteria} />
        : <SimulationPreparation journey={journey} onStarted={setAttempt} onJourneyChanged={changeJourney} canTestAllLevels={canTestAllLevels} companyContext={companyContext} onReviewFoundations={foundationsDrawer.open} backAction={backAction} />}
      <SimulationCrmDraftArchive drafts={drafts} />
    </div>
    {foundations.isOpen && <LevelZeroWorkspace presentation={canTestAllLevels ? "page" : "dialog"} onComplete={foundations.close} onExitReview={foundations.close} nextLevelAction={canTestAllLevels ? { onAdvance: advanceToLevelOne, isPending: modules.pending, error: modules.error } : undefined} reviewReturnLabel={modules.isCatalogOpen && canTestAllLevels ? "Voltar aos módulos" : undefined} />}
    <FoundationsDrawer open={foundationsDrawer.isOpen} onOpenChange={(open) => { if (!open) foundationsDrawer.close(); }} />
  </>;
}
