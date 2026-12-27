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
import { DiagnosisDrawer } from "@/components/simulation/diagnosis-drawer";
import { DiagnosisPanel } from "@/components/simulation/diagnosis-panel";
import { LeaveConversationDialog } from "@/components/simulation/leave-conversation-dialog";
import { NegotiationPanel } from "@/components/simulation/negotiation-panel";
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
import { LEVEL_ONE_DECISION_PROMPTS } from "@/constants/pedagogy";
import { useSimulationController } from "@/hooks/use-simulation-controller";
import { useSimulationClock } from "@/hooks/use-simulation-clock";
import { useDiagnosisDrawer } from "@/hooks/use-diagnosis-drawer";
import { useOffer } from "@/hooks/use-offer";
import { useReadingPause } from "@/hooks/use-reading-pause";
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
  decisionMessage,
  hideVerdicts,
  levelOneConversation,
} from "@/helpers/game/level-one-decision";
import {
  emptyDiagnosis,
  questionsLeft,
  questionsLeftText,
} from "@/helpers/game/level-two-progress";
import { negotiationNotices } from "@/helpers/game/level-three-progress";
import { getSimulationOutcome } from "@/helpers/simulation/outcome";
import type {
  GamePhase,
  IcpCriteria,
  LevelDefinition,
  UserJourney,
} from "@/types/domain";
import { cn } from "@/lib/utils";
import type { LevelOneDecision, LevelOneSupport } from "@/types/pedagogy";
import type {
  ArchivedCrmDraft,
  WorkspaceAuthorityHandle,
} from "@/types/simulation-ui";
import type {
  AttemptChecklistItem,
  AttemptDiagnosis,
  AttemptNegotiation,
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
  const [nextPhase, setNextPhase] = useState<GamePhase | null>(null);
  const leaving = useRef(false);
  const level = LEVELS[session.attempt.levelId];
  const outcome = getSimulationOutcome(session.attempt, session.journey);
  const resultKey = `${session.attempt.id}:${session.attempt.stateVersion}`;
  const [reading, finishReading] = useReadingPause(session.attempt);
  const showResult =
    Boolean(outcome) && !reading && dismissedResult !== resultKey;
  const navigationLocked = isBusy || session.attempt.status !== "active";
  const conversation = levelOneConversation(session.attempt);
  const support = conversation.closed
    ? "ended"
    : levelOneSupport(session.attempt, remainingMs);
  const checklist = visibleChecklist(session.attempt, icpCriteria, reading);
  const levelOneQuestionsLeft =
    session.attempt.levelId === 1 &&
    session.attempt.status === "active" &&
    !conversation.closed
      ? questionsLeft(conversation)
      : null;
  const offer = useOffer(session.attempt, controller.lead?.name, seller);
  const diagnosis = session.attempt.levelId === 2 ? (session.attempt.diagnosis ?? null) : null;
  const diagnosisActive = session.attempt.status === "active";
  const [diagnosisOpen, setDiagnosisOpen] = useDiagnosisDrawer(diagnosis?.moment ?? null);
  function changePhase(phase: GamePhase) {
    const started = session.messages.some((message) => message.role === "user");
    if (started) setNextPhase(phase);
    else transition.change(phase);
  }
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
      offer={offer}
      remainingMs={remainingMs}
      isBusy={isBusy}
      backAction={backAction}
      seller={seller}
      onRestart={restart}
      onReview={onReview}
      onShowResult={
        outcome
          ? () => {
              finishReading();
              setDismissedResult("");
            }
          : null
      }
      icpCriteria={icpCriteria}
      onOpenDrawer={
        diagnosisActive && diagnosis?.moment === "ready" && !diagnosisOpen
          ? () => setDiagnosisOpen(true)
          : null
      }
      drawer={
        diagnosis &&
        diagnosisActive &&
        diagnosisOpen && (
          <DiagnosisDrawer
            key={session.attempt.id}
            attemptId={session.attempt.id}
            onClose={
              diagnosis.moment === "ready" ? () => setDiagnosisOpen(false) : null
            }
            leadName={controller.lead?.name}
            diagnosis={diagnosis}
            pending={isBusy}
            onSubmit={(text) => void controller.submitDiagnosis(text)}
          />
        )
      }
      suggestion={
        checklist.length > 0 && (
          <>
            <QuestionsLeft count={levelOneQuestionsLeft} />
            <SupportStep
              support={support}
              progress={buildLevelOneProgress(checklist, session.vagueFactId)}
            />
          </>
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
          // At level three every win is celebrated over the last messages, and only once.
          session.attempt.levelId === 3
            ? session.attempt.status === "completed"
            : !reading &&
              (outcome?.kind === "level_complete" ||
                outcome?.kind === "track_complete")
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
        onChange={changePhase}
      />
      <LeaveConversationDialog
        open={nextPhase !== null}
        leadName={controller.lead?.name}
        onCancel={() => setNextPhase(null)}
        onConfirm={() => {
          if (nextPhase) transition.change(nextPhase);
          setNextPhase(null);
        }}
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
          <ArenaPanels
            chat={chat}
            crm={crmPanel}
            level={level}
            phase={session.attempt.phase}
            support={support}
            checklist={checklist}
            questionsLeft={levelOneQuestionsLeft}
            vagueFactId={session.vagueFactId}
            onReview={onReview}
            diagnosis={diagnosis}
            leadName={controller.lead?.name}
            ideas={session.ideas}
            negotiation={offer.negotiation}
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
  offer: ReturnType<typeof useOffer>;
  remainingMs: number | null;
  isBusy: boolean;
  backAction?: ReactNode;
  seller?: LevelOneSeller;
  icpCriteria: IcpCriteria | null;
  onRestart: () => void;
  onReview: (origin?: HTMLElement) => void;
  onShowResult: (() => void) | null;
  suggestion?: ReactNode;
  drawer?: ReactNode;
  onOpenDrawer?: (() => void) | null;
};

function ArenaChat({
  controller,
  offer,
  remainingMs,
  isBusy,
  backAction,
  seller,
  icpCriteria,
  onRestart,
  onReview,
  onShowResult,
  suggestion,
  drawer,
  onOpenDrawer,
}: ArenaChatProps) {
  const { session, stream } = controller;
  const awaitingLead = needsLeadOpening(session.attempt);
  const introduction = needsLevelOneIntroduction(session.attempt)
    ? buildLevelOneIntroduction({
        leadName: controller.lead?.name,
        seller,
        levelId: session.attempt.levelId,
      })
    : offer.pending
      ? offer.message
      : null;
  function introduce() {
    if (offer.pending) offer.send();
    else if (introduction) void controller.submitMessage(introduction);
  }
  return (
    <SimulationChat
      backAction={backAction}
      suggestion={suggestion}
      drawer={drawer}
      onOpenDrawer={onOpenDrawer}
      model={{
        bossLocked: session.attempt.status !== "active",
        feedback: session.feedback,
        failureCodes: session.failureCodes,
        decisionNotice: session.decisionNotice,
        input: session.input,
        isBusy,
        isStreaming: stream.streamState.status === "streaming",
        level: LEVELS[session.attempt.levelId],
        messages: offer.conversation(session.messages),
        offerPending: offer.pending,
        awaitingLead,
        lead: controller.lead,
        remainingMs,
        conversationClosed:
          levelOneConversation(session.attempt).closed ||
          session.attempt.diagnosis?.moment === "closed",
        decision: decisionModel(controller, icpCriteria),
        negotiationNotices: negotiationNotices(session.attempt),
        phase: session.attempt.phase,
        streamState: stream.streamState,
        introduction,
        onInputChange: session.setInput,
        onSubmit: () => void controller.submitMessage(),
        onIntroduce: introduce,
        onSynchronize: controller.synchronize,
        onRestart,
        onReview,
        onShowResult,
      }}
    />
  );
}

// The browser sends the message the seller will read; the server judges only which button was pressed.
function decisionModel(
  { session, submitDecision }: ArenaChatProps["controller"],
  icpCriteria: IcpCriteria | null,
) {
  const { attempt } = session;
  if (attempt.status !== "active" || !levelOneConversation(attempt).closed)
    return null;
  const open = attempt.checklist.some((item) => item.state === "pending");
  return {
    prompt: LEVEL_ONE_DECISION_PROMPTS[open ? "outOfQuestions" : "answered"],
    onDecide: (decision: LevelOneDecision) =>
      void submitDecision(
        decision,
        decisionMessage(decision, { checklist: attempt.checklist, icpCriteria }),
      ),
  };
}

function ArenaPanels({
  chat,
  crm,
  level,
  phase,
  support,
  checklist,
  questionsLeft,
  vagueFactId,
  onReview,
  diagnosis,
  leadName,
  ideas,
  negotiation,
}: {
  chat: React.ReactNode;
  crm: React.ReactNode;
  level: LevelDefinition;
  phase: GamePhase;
  support: LevelOneSupport;
  checklist: AttemptChecklistItem[];
  questionsLeft: number | null;
  vagueFactId: string | null;
  onReview: (origin?: HTMLElement) => void;
  diagnosis: AttemptDiagnosis | null;
  leadName: string | null | undefined;
  ideas: string[] | null;
  negotiation: AttemptNegotiation | null;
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
          questionsLeft={questionsLeft}
          vagueFactId={vagueFactId}
          onReview={onReview}
          diagnosis={diagnosis}
          leadName={leadName}
          ideas={ideas}
          negotiation={negotiation}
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

const PAUSED_ALERT_TEXT = "O relógio pausa enquanto o lead responde.";

type LevelOneProgress = ReturnType<typeof buildLevelOneProgress>;

// The attempt receives its checklist with the lead's first message, so the panel shows the company's criteria until then.
function visibleChecklist(
  attempt: AttemptView,
  icpCriteria: IcpCriteria | null,
  reading: boolean,
) {
  // The negotiation shows its stages instead of a checklist.
  if (attempt.levelId === 3) return [];
  if (needsLeadOpening(attempt))
    return attempt.levelId === 2 ? [] : buildPendingChecklist(icpCriteria);
  return attempt.status === "active" || reading
    ? hideVerdicts(attempt.checklist)
    : attempt.checklist;
}

function QuestionsLeft({ count }: { count: number | null }) {
  return count === null ? null : (
    <p className="text-sm leading-5 font-medium">{questionsLeftText(count)}</p>
  );
}

export function ConversationSupport({
  level,
  phase,
  support,
  checklist,
  questionsLeft,
  vagueFactId,
  onReview,
  diagnosis,
  leadName,
  ideas,
  negotiation,
}: {
  level: LevelDefinition;
  phase: GamePhase;
  support: LevelOneSupport;
  checklist: AttemptChecklistItem[];
  questionsLeft?: number | null;
  vagueFactId: string | null;
  onReview: (origin?: HTMLElement) => void;
  diagnosis?: AttemptDiagnosis | null;
  leadName?: string | null;
  ideas?: string[] | null;
  negotiation?: AttemptNegotiation | null;
}) {
  const showChecklist = level.id !== 2 && checklist.length > 0;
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
          <SupportBody
            level={level}
            phase={phase}
            support={support}
            checklist={checklist}
            questionsLeft={questionsLeft ?? null}
            vagueFactId={vagueFactId}
            diagnosis={diagnosis ?? null}
            leadName={leadName}
            ideas={ideas ?? null}
            negotiation={negotiation ?? null}
          />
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

type SupportBodyProps = {
  level: LevelDefinition;
  phase: GamePhase;
  support: LevelOneSupport;
  checklist: AttemptChecklistItem[];
  questionsLeft: number | null;
  vagueFactId: string | null;
  diagnosis: AttemptDiagnosis | null;
  leadName: string | null | undefined;
  ideas: string[] | null;
  negotiation: AttemptNegotiation | null;
};

// Each level brings its own support. The first match returns, so a new level adds a branch, not a nested ternary.
function SupportBody(props: SupportBodyProps) {
  const { level, phase, leadName, ideas } = props;
  if (level.id === 2)
    return <DiagnosisPanel leadName={leadName} phase={phase} diagnosis={props.diagnosis ?? emptyDiagnosis(phase)} ideas={ideas} />;
  if (level.id === 3)
    return <NegotiationPanel leadName={leadName} phase={phase} negotiation={props.negotiation} ideas={ideas} />;
  if (props.checklist.length > 0) return <ChecklistSupport {...props} />;
  return (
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
  );
}

function ChecklistSupport({
  phase,
  support,
  checklist,
  questionsLeft,
  vagueFactId,
}: SupportBodyProps) {
  const progress = buildLevelOneProgress(checklist, vagueFactId);
  return (
    <div>
      {/* The first suggestion of the challenge shows up on its own, so screen readers need a region that was already there. */}
      <div
        aria-live={phase === "boss" ? "polite" : undefined}
        className="flex flex-col gap-3 not-empty:pb-4 max-lg:hidden"
      >
        <QuestionsLeft count={questionsLeft} />
        <SupportStep support={support} progress={progress} />
      </div>
      <ul
        className="flex flex-col gap-4"
        aria-label="Critérios do ICP"
      >
        {checklist.map((item) => (
          <ChecklistItem key={item.id} item={item} />
        ))}
      </ul>
    </div>
  );
}

function SupportStep({
  support,
  progress,
}: {
  support: LevelOneSupport;
  progress: LevelOneProgress | null;
}) {
  if (support === "ended" || support === "independent") return null;
  if (!progress?.currentStep) return null;
  return (
    <>
      <p className="text-sm leading-5">{progress.currentStep.instruction}</p>
      <p className="text-xs leading-5 text-muted-foreground">
        Ex.: {progress.currentStep.example}
      </p>
    </>
  );
}
