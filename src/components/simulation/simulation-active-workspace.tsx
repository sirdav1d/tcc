"use client";

import {
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { BookOpen, CircleAlert } from "lucide-react";
import { ChecklistItem } from "@/components/simulation/level-one-checklist";
import { LevelCompleteConfetti } from "@/components/simulation/level-complete-confetti";
import { SimulationChat } from "@/components/simulation/simulation-chat";
import { SimulationCrm } from "@/components/simulation/simulation-crm";
import { SimulationStageTabs } from "@/components/simulation/simulation-stage-tabs";
import { SimulationResult } from "@/components/simulation/simulation-result";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEVELS } from "@/constants/levels";
import { LEAD_OPENED_LEVELS } from "@/constants/game";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { useSimulationClock } from "@/hooks/use-simulation-clock";
import { useJourneyTransition } from "@/hooks/use-journey-transition";
import {
  needsLeadOpening,
  needsLevelOneIntroduction,
} from "@/helpers/game/scenarios";
import {
  buildLevelOneIntroduction,
  buildLevelOneProgress,
  buildPendingChecklist,
  levelOneSupport,
} from "@/helpers/game/level-one-progress";
import {
  buildLevelTwoProgress,
  buildPendingDiagnosis,
} from "@/helpers/game/level-two-progress";
import { getSimulationOutcome } from "@/helpers/simulation/outcome";
import type {
  GameLevelId,
  GamePhase,
  IcpCriteria,
  LevelDefinition,
  UserJourney,
} from "@/types/domain";
import { cn } from "@/lib/utils";
import type { LevelOneSupport } from "@/types/pedagogy";
import type {
  ArchivedCrmDraft,
  WorkspaceAuthorityHandle,
} from "@/types/simulation-ui";
import type {
  AttemptChecklistItem,
  AttemptView,
  LevelOneSeller,
} from "@/types/simulation";

type ActiveWorkspaceProps = {
  ref: Ref<WorkspaceAuthorityHandle>;
  initialInput: string;
  journey: UserJourney;
  attempt: AttemptView;
  onJourneyChanged: (journey: UserJourney) => void;
  preserveDraft: (draft: ArchivedCrmDraft) => void;
  canTestAllLevels: boolean;
  onReviewFoundations: (origin?: HTMLElement) => void;
  onLeaveAttempt: () => void;
  backAction?: ReactNode;
  seller?: LevelOneSeller;
  icpCriteria: IcpCriteria | null;
};

export function ActiveWorkspace({ ref, ...props }: ActiveWorkspaceProps) {
  const controller = useSimulationController(
    props.journey,
    props.attempt,
    props.preserveDraft,
    props.onJourneyChanged,
    props.initialInput,
  );
  const transition = useJourneyTransition(
    controller.session.journey,
    (next) => {
      controller.session.setJourney(next);
      props.onJourneyChanged(next);
    },
    controller.prepareDeparture,
    props.canTestAllLevels,
  );
  const isBusy =
    controller.pending ||
    controller.stream.streamState.status === "streaming" ||
    transition.pending;
  useImperativeHandle(ref, () => ({
    read: () => ({
      attempt: controller.session.attempt,
      journey: controller.session.journey,
      draft: controller.crm.getDraft(),
      message: controller.session.input,
    }),
    hydrate: controller.receiveAuthority,
    prepareDeparture: controller.prepareDeparture,
    isBusy: () => isBusy,
  }));
  const clock = useSimulationClock(
    controller.session.attempt,
    controller.synchronize,
    isBusy,
  );
  return (
    <ActiveArena
      controller={controller}
      transition={transition}
      remainingMs={clock.remainingMs}
      isBusy={isBusy}
      canTestAllLevels={props.canTestAllLevels}
      onReview={props.onReviewFoundations}
      onLeave={props.onLeaveAttempt}
      backAction={props.backAction}
      seller={props.seller}
      icpCriteria={props.icpCriteria}
    />
  );
}

type ArenaProps = {
  controller: ReturnType<typeof useSimulationController>;
  transition: ReturnType<typeof useJourneyTransition>;
  remainingMs: number | null;
  isBusy: boolean;
  canTestAllLevels: boolean;
  onReview: (origin?: HTMLElement) => void;
  onLeave: () => void;
  backAction?: ReactNode;
  seller?: LevelOneSeller;
  icpCriteria: IcpCriteria | null;
};

function ActiveArena({
  controller,
  transition,
  remainingMs,
  isBusy,
  canTestAllLevels,
  onReview,
  onLeave,
  backAction,
  seller,
  icpCriteria,
}: ArenaProps) {
  const { session, crm } = controller;
  const [dismissedResult, setDismissedResult] = useState("");
  const [departureError, setDepartureError] = useState("");
  const leaving = useRef(false);
  const level = LEVELS[session.attempt.levelId];
  const outcome = getSimulationOutcome(session.attempt, session.journey);
  const resultKey = `${session.attempt.id}:${session.attempt.stateVersion}`;
  const showResult = Boolean(outcome) && dismissedResult !== resultKey;
  const navigationLocked = isBusy || session.attempt.status !== "active";
  const support = levelOneSupport(session.attempt, remainingMs);
  const checklist = needsLeadOpening(session.attempt)
    ? pendingChecklist(session.attempt.levelId, icpCriteria)
    : session.attempt.checklist;
  async function continueFromResult() {
    if (isBusy || leaving.current) return;
    if (outcome?.bossUnlocked) {
      transition.change("boss");
      return;
    }
    await leaveAttempt();
  }
  async function leaveAttempt() {
    if (isBusy || leaving.current) return;
    leaving.current = true;
    try {
      await controller.prepareDeparture();
      onLeave();
    } catch {
      setDepartureError(
        "Não foi possível continuar. Seu rascunho foi preservado.",
      );
    } finally {
      leaving.current = false;
    }
  }
  async function restart() {
    if (
      session.journey.currentLevel !== session.attempt.levelId ||
      session.journey.phase !== session.attempt.phase
    )
      await leaveAttempt();
    else await controller.restart();
  }
  const chat = (
    <ArenaChat
      controller={controller}
      remainingMs={remainingMs}
      isBusy={isBusy}
      backAction={backAction}
      seller={seller}
      onRestart={restart}
      onReview={onReview}
      suggestion={
        checklist.length > 0 && (
          <SupportStep
            support={support}
            progress={checklistProgress(
              session.attempt.levelId,
              checklist,
              session.vagueFactId,
              support,
            )}
          />
        )
      }
    />
  );
  const crmPanel = (
    <SimulationCrm
      model={{
        crm: crm.crm,
        pending: crm.pending,
        saving: crm.saving,
        error: crm.error,
        conflicts: crm.conflicts,
        disabled: session.attempt.status !== "active",
        onResolveConflict: crm.resolveConflict,
        onRetry: () => {
          void crm.flush().catch(() => undefined);
        },
        onFieldBlur: () => {
          void crm.flush().catch(() => undefined);
        },
        onFieldChange: crm.updateField,
      }}
    />
  );
  return (
    <>
      <LevelCelebration
        attempt={session.attempt}
        completed={
          outcome?.kind === "level_complete" ||
          outcome?.kind === "track_complete"
        }
      />
      <SimulationStageTabs
        phase={session.attempt.phase}
        allowed={
          canTestAllLevels
            ? ["briefing", "warmup", "simulation", "boss"]
            : transition.allowed
        }
        disabled={navigationLocked}
        onChange={(phase) => transition.change(phase)}
      />
      {transition.error && (
        <Alert variant="destructive">
          <AlertDescription>{transition.error}</AlertDescription>
        </Alert>
      )}
      {departureError && (
        <Alert variant="destructive">
          <AlertDescription>{departureError}</AlertDescription>
        </Alert>
      )}
      {/* An abandoned attempt was never evaluated: the session feedback would be the guidance of an earlier turn. */}
      {showResult ? (
        <SimulationResult
          attempt={session.attempt}
          journey={session.journey}
          feedback={
            session.attempt.status === "abandoned" ? "" : session.feedback
          }
          pending={isBusy}
          onContinue={continueFromResult}
          onRestart={restart}
          onViewConversation={() => setDismissedResult(resultKey)}
          onReviewFoundations={onReview}
          backAction={backAction}
        />
      ) : (
        <>
          {outcome && (
            <Button onClick={() => setDismissedResult("")} variant="outline">
              Ver resultado da tentativa
            </Button>
          )}
          <ArenaPanels
            chat={chat}
            crm={crmPanel}
            level={level}
            phase={session.attempt.phase}
            support={support}
            checklist={checklist}
            vagueFactId={session.vagueFactId}
            onReview={onReview}
          />
        </>
      )}
    </>
  );
}

// Reopening a page on a finished level must not celebrate it again.
function LevelCelebration({
  attempt,
  completed,
}: {
  attempt: AttemptView;
  completed: boolean;
}) {
  const [endedOnLoad] = useState(
    attempt.status === "active" ? null : attempt.id,
  );
  return completed && attempt.id !== endedOnLoad ? (
    <LevelCompleteConfetti key={attempt.id} />
  ) : null;
}

type ArenaChatProps = {
  controller: ReturnType<typeof useSimulationController>;
  remainingMs: number | null;
  isBusy: boolean;
  backAction?: ReactNode;
  seller?: LevelOneSeller;
  onRestart: () => void;
  onReview: (origin?: HTMLElement) => void;
  suggestion?: ReactNode;
};

function ArenaChat({
  controller,
  remainingMs,
  isBusy,
  backAction,
  seller,
  onRestart,
  onReview,
  suggestion,
}: ArenaChatProps) {
  const { session, stream } = controller;
  const awaitingLead = needsLeadOpening(session.attempt);
  const introduction = needsLevelOneIntroduction(session.attempt)
    ? buildLevelOneIntroduction({
        leadName: controller.lead?.name,
        seller,
        levelId: session.attempt.levelId,
      })
    : null;
  function introduce() {
    if (introduction) void controller.submitMessage(introduction);
  }
  return (
    <SimulationChat
      backAction={backAction}
      suggestion={suggestion}
      model={{
        bossLocked: session.attempt.status !== "active",
        feedback: session.feedback,
        failureCodes: session.failureCodes,
        decisionNotice: session.decisionNotice,
        input: session.input,
        isBusy,
        isStreaming: stream.streamState.status === "streaming",
        level: LEVELS[session.attempt.levelId],
        messages: session.messages,
        awaitingLead,
        lead: controller.lead,
        remainingMs,
        phase: session.attempt.phase,
        streamState: stream.streamState,
        introduction,
        onInputChange: session.setInput,
        onSubmit: () => void controller.submitMessage(),
        onIntroduce: introduce,
        onSynchronize: controller.synchronize,
        onRestart,
        onReview,
      }}
    />
  );
}

function ArenaPanels({
  chat,
  crm,
  level,
  phase,
  support,
  checklist,
  vagueFactId,
  onReview,
}: {
  chat: React.ReactNode;
  crm: React.ReactNode;
  level: LevelDefinition;
  phase: GamePhase;
  support: LevelOneSupport;
  checklist: AttemptChecklistItem[];
  vagueFactId: string | null;
  onReview: (origin?: HTMLElement) => void;
}) {
  if (!level.crmRequired)
    return (
      <div
        className={cn(
          "grid min-w-0 gap-6",
          LEAD_OPENED_LEVELS.has(level.id)
            ? "lg:grid-cols-[minmax(0,1fr)_360px]"
            : "lg:grid-cols-[minmax(0,1fr)_320px]",
        )}
      >
        {chat}
        <ConversationSupport
          level={level}
          phase={phase}
          support={support}
          checklist={checklist}
          vagueFactId={vagueFactId}
          onReview={onReview}
        />
      </div>
    );
  return (
    <Tabs defaultValue="conversation" className="min-w-0 gap-4">
      <TabsList
        variant="segmented"
        className="lg:hidden"
        aria-label="Área da tentativa"
      >
        <TabsTrigger value="conversation">Conversa</TabsTrigger>
        <TabsTrigger value="crm">CRM</TabsTrigger>
      </TabsList>
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <TabsContent
          forceMount
          value="conversation"
          className="data-[state=inactive]:hidden lg:data-[state=inactive]:block"
        >
          {chat}
        </TabsContent>
        <TabsContent
          forceMount
          value="crm"
          className="data-[state=inactive]:hidden lg:data-[state=inactive]:block"
        >
          {crm}
        </TabsContent>
      </div>
    </Tabs>
  );
}

const ASSISTED_DECISION_TEXT =
  "O lead já respondeu tudo. Agora a decisão é sua.";
const PAUSED_ALERT_TEXT = "O relógio pausa enquanto o lead responde.";

type LevelOneProgress = ReturnType<typeof buildLevelOneProgress>;

// The attempt receives its checklist with the lead's first message, so the panel shows these items until then.
function pendingChecklist(levelId: GameLevelId, icpCriteria: IcpCriteria | null) {
  return levelId === 2 ? buildPendingDiagnosis() : buildPendingChecklist(icpCriteria);
}

function checklistProgress(
  levelId: GameLevelId,
  checklist: AttemptChecklistItem[],
  vagueFactId: string | null,
  support: LevelOneSupport,
): LevelOneProgress {
  return levelId === 2
    ? buildLevelTwoProgress(checklist, vagueFactId)
    : buildLevelOneProgress(checklist, vagueFactId, support);
}

export function ConversationSupport({
  level,
  phase,
  support,
  checklist,
  vagueFactId,
  onReview,
}: {
  level: LevelDefinition;
  phase: GamePhase;
  support: LevelOneSupport;
  checklist: AttemptChecklistItem[];
  vagueFactId: string | null;
  onReview: (origin?: HTMLElement) => void;
}) {
  const showChecklist = checklist.length > 0;
  const progress = showChecklist
    ? checklistProgress(level.id, checklist, vagueFactId, support)
    : null;
  return (
    <Card
      variant="lesson"
      className="h-auto lg:min-h-(--simulation-panel-height)"
    >
      <CardHeader>
        <CardTitle>
          <h3 className="text-lg">Nesta conversa</h3>
        </CardTitle>
        {!showChecklist && <CardDescription>{level.objective}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div
          role="region"
          aria-label="Apoio à conversa"
          className={
            showChecklist
              ? "flex flex-col gap-3 px-(--card-spacing)"
              : "flex flex-col gap-4 px-(--card-spacing) pb-2"
          }
        >
          {showChecklist ? (
            <div>
              {/* The first suggestion of the challenge shows up on its own, so screen readers need a region that was already there. */}
              <div
                aria-live={phase === "boss" ? "polite" : undefined}
                className="flex flex-col gap-3 not-empty:pb-4 max-lg:hidden"
              >
                <SupportStep support={support} progress={progress} />
              </div>
              <ul
                className="flex flex-col gap-4"
                aria-label={level.id === 2 ? "O que descobrir" : "Critérios do ICP"}
              >
                {checklist.map((item) => (
                  <ChecklistItem key={item.id} item={item} />
                ))}
              </ul>
            </div>
          ) : (
            <ol className="flex flex-col gap-6">
              {level.warmup.map((objective, index) => (
                <li
                  className="flex items-start gap-2.5 text-sm leading-6"
                  key={objective}
                >
                  <span className="text-xs text-muted-foreground">
                    0{index + 1}
                  </span>
                  {objective}
                </li>
              ))}
            </ol>
          )}
          {phase === "boss" && (
            <Alert className="py-2.5" role="note">
              <CircleAlert />
              <AlertDescription>{PAUSED_ALERT_TEXT}</AlertDescription>
            </Alert>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-3 border-0">
        <Button
          variant="outline"
          className="w-full"
          onClick={(event) => onReview(event.currentTarget)}
        >
          <BookOpen data-icon="inline-start" />
          Revisar fundamentos
        </Button>
      </CardFooter>
    </Card>
  );
}

function SupportStep({
  support,
  progress,
}: {
  support: LevelOneSupport;
  progress: LevelOneProgress | null;
}) {
  if (!progress || support === "ended" || support === "independent")
    return null;
  if (progress.currentStep)
    return (
      <>
        <p className="text-sm leading-5">{progress.currentStep.instruction}</p>
        <p className="text-xs leading-5 text-muted-foreground">
          Ex.: {progress.currentStep.example}
        </p>
      </>
    );
  if (support === "assisted")
    return <p className="text-sm leading-5">{ASSISTED_DECISION_TEXT}</p>;
  return (
    <>
      <p className="text-sm leading-5">{progress.decisionInstruction}</p>
      {progress.decisionExamples && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs leading-5 text-muted-foreground">
            <strong className="font-medium">Para avançar:</strong>{" "}
            {progress.decisionExamples.advance}
          </p>
          <p className="text-xs leading-5 text-muted-foreground">
            <strong className="font-medium">Para desqualificar:</strong>{" "}
            {progress.decisionExamples.disqualify}
          </p>
        </div>
      )}
    </>
  );
}
