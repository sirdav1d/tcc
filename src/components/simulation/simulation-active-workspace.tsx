"use client";

import {
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { BookOpen, CircleAlert } from "lucide-react";
import { CompanyPanel } from "@/components/simulation/company-panel";
import { ChecklistSupport, QuestionsLeft, SupportStep } from "@/components/simulation/level-one-checklist";
import { DiagnosisDrawer } from "@/components/simulation/diagnosis-drawer";
import { DiagnosisPanel } from "@/components/simulation/diagnosis-panel";
import { LeaveConversationDialog } from "@/components/simulation/leave-conversation-dialog";
import { NegotiationPanel } from "@/components/simulation/negotiation-panel";
import { LevelCompleteConfetti } from "@/components/simulation/level-complete-confetti";
import { SalePanel } from "@/components/simulation/sale-panel";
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
import { LEVELS_READ_BEFORE_RESULT } from "@/constants/game";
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
import { levelTwoDiagnosis, missingStageNotices, questionsLeft } from "@/helpers/game/level-two-progress";
import { buildOfferMessage, leadRef, negotiationNotices } from "@/helpers/game/level-three-progress";
import { buildMeetingMessage, reportBlock, reportRefusal } from "@/helpers/game/level-five-progress";
import { getSimulationOutcome } from "@/helpers/simulation/outcome";
import type {
  GamePhase,
  IcpCriteria,
  LevelDefinition,
  UserJourney,
} from "@/types/domain";
import type { LevelOneDecision, LevelOneSupport } from "@/types/pedagogy";
import type {
  ArchivedCrmDraft,
  WorkspaceAuthorityHandle,
} from "@/types/simulation-ui";
import type {
  AttemptChecklistItem,
  AttemptDiagnosis,
  AttemptNegotiation,
  AttemptSale,
  AttemptView,
  LevelOneSeller,
} from "@/types/simulation";

type ActiveWorkspaceProps = {
  ref: Ref<WorkspaceAuthorityHandle>;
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
  const support = awaitingDecision(session.attempt)
    ? "ended"
    : levelOneSupport(session.attempt, remainingMs);
  const checklist = visibleChecklist(session.attempt, icpCriteria, reading);
  const levelOneQuestionsLeft = visibleQuestionsLeft(session.attempt);
  const offer = useOffer(session.attempt, controller.lead?.name, seller);
  const diagnosis = useDiagnosisTurn(controller, isBusy);
  const report = useReportTurn(controller, isBusy);
  const written = session.attempt.levelId === 2 ? diagnosis : report;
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
      ending={reading ? reportRefusal(session.attempt) : null}
      icpCriteria={icpCriteria}
      opener={written.opener}
      drawer={written.drawer}
      suggestion={
        checklist.length > 0 && inProfile(session.attempt) && (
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
        locked: crmLock(session.attempt, controller.reporting, crm.pending),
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
          // Here every win is celebrated over the last messages, and only once.
          LEVELS_READ_BEFORE_RESULT.has(session.attempt.levelId)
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
            icpCriteria={icpCriteria}
            level={level}
            phase={session.attempt.phase}
            support={support}
            checklist={checklist}
            questionsLeft={levelOneQuestionsLeft}
            vagueFactId={session.vagueFactId}
            onReview={onReview}
            diagnosis={session.attempt.diagnosis ?? null}
            leadName={controller.lead?.name}
            ideas={session.ideas}
            negotiation={offer.negotiation}
            sale={session.attempt.sale ?? null}
          />
        </>
      )}
    </>
  );
}

// What the seller writes in the place of the field, and the button that opens it.
type WrittenTurn = { drawer: ReactNode; opener: { label: string; onOpen: () => void } | null };
const NOTHING_TO_WRITE: WrittenTurn = { drawer: null, opener: null };

// The diagnosis of Level 2, which the game opens.
function useDiagnosisTurn({ session, lead, submitDiagnosis }: ArenaProps["controller"], isBusy: boolean): WrittenTurn {
  const { attempt } = session;
  const diagnosis = attempt.levelId === 2 ? (attempt.diagnosis ?? null) : null;
  const { open, setOpen, waiting } = useDiagnosisDrawer(diagnosis?.moment ?? null, Boolean(session.input.trim()));
  if (attempt.status !== "active" || !diagnosis) return NOTHING_TO_WRITE;
  const closable = diagnosis.moment === "ready";
  if (!open) return { drawer: null, opener: closable && !waiting ? { label: "Escrever diagnóstico", onOpen: () => setOpen(true) } : null };
  return {
    opener: null,
    drawer: <DiagnosisDrawer key={attempt.id} attemptId={attempt.id} leadName={lead?.name} pending={isBusy} diagnosis={diagnosis} onClose={closable ? () => setOpen(false) : null} onSubmit={(text) => void submitDiagnosis(text)} />,
  };
}

// The report of Level 5, which the seller opens once the lead is convinced.
function useReportTurn({ session, lead, crm, submitReport }: ArenaProps["controller"], isBusy: boolean): WrittenTurn {
  const { attempt } = session;
  // By attempt, so the report of the next conversation does not open on its own.
  const [openId, setOpenId] = useState<string | null>(null);
  const handoff = attempt.status === "active" && attempt.sale?.gate === "report" ? attempt.sale.handoff : null;
  if (!handoff) return NOTHING_TO_WRITE;
  if (openId !== attempt.id) return { drawer: null, opener: { label: "Escrever relatório", onOpen: () => setOpenId(attempt.id) } };
  const name = leadRef(lead?.name);
  return {
    opener: null,
    drawer: (
      <DiagnosisDrawer
        key={attempt.id}
        attemptId={attempt.id}
        leadName={lead?.name}
        pending={isBusy}
        noun="relatório"
        title={`Do que ${name} precisa, por que quase não comprou e o que vocês combinaram?`}
        hint={`Cite duas coisas que ${name} contou e a condição que vocês combinaram, com o número certo.`}
        blocked={reportBlock(crm.crm)}
        diagnosis={{ submissionsLeft: handoff.reportsLeft, notice: handoff.notice, draft: null }}
        onClose={() => setOpenId(null)}
        onSubmit={(text) => void submitReport(text)}
      />
    ),
  };
}

// Why the CRM cannot change now, in the words the panel shows.
function crmLock(attempt: AttemptView, reporting: boolean, unsaved: boolean): string | null {
  if (attempt.status !== "active") return unsaved ? "A partida acabou. O que você não salvou no CRM continua guardado nesta página." : "A partida acabou. O CRM está salvo.";
  if (attempt.sale?.gate === "schedule") return "O relatório foi aprovado. O CRM não pode mais ser alterado.";
  return reporting ? "O relatório está sendo conferido. O CRM volta a aceitar alterações se ele for recusado." : null;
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
  ending: string | null;
  suggestion?: ReactNode;
} & WrittenTurn;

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
  ending,
  suggestion,
  drawer,
  opener,
}: ArenaChatProps) {
  const { session, stream } = controller;
  const awaitingLead = needsLeadOpening(session.attempt);
  const ready = readyMessage(controller, offer, seller);
  return (
    <SimulationChat
      backAction={backAction}
      suggestion={suggestion}
      drawer={drawer}
      opener={opener}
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
        offerPending: ready.isOffer,
        awaitingLead,
        lead: controller.lead,
        remainingMs,
        conversationClosed:
          awaitingDecision(session.attempt) ||
          session.attempt.sale?.gate === "schedule" ||
          (session.attempt.levelId === 2 &&
            session.attempt.diagnosis?.moment === "closed"),
        decision: decisionModel(controller, icpCriteria),
        meeting: meetingModel(controller),
        negotiationNotices: negotiationNotices(session.attempt) ?? missingStageNotices(session.attempt),
        phase: session.attempt.phase,
        streamState: stream.streamState,
        introduction: ready.message,
        onInputChange: session.setInput,
        onSubmit: () => void controller.submitMessage(),
        onIntroduce: ready.send,
        onSynchronize: controller.synchronize,
        onRestart,
        onReview,
        onShowResult,
        ending,
      }}
    />
  );
}

// The message the seller sends with one click, in the place of the field: the introduction, or the offer. At Level 4 the server says
// when the offer can go, and it is a turn of the conversation.
function readyMessage(
  controller: ArenaChatProps["controller"],
  offer: ArenaChatProps["offer"],
  seller?: LevelOneSeller,
) {
  const { attempt } = controller.session;
  const leadName = controller.lead?.name;
  if (needsLevelOneIntroduction(attempt)) {
    const message = buildLevelOneIntroduction({ leadName, seller, levelId: attempt.levelId });
    return { message, isOffer: false, send: () => void controller.submitMessage(message) };
  }
  const saleOffer = attempt.status === "active" && attempt.sale?.gate === "send-offer" ? attempt.sale.offer : null;
  if (saleOffer) {
    const message = buildOfferMessage({ leadName, offer: saleOffer, midConversation: true });
    return { message, isOffer: true, send: () => void controller.submitGate("offer", message) };
  }
  return { message: offer.pending ? offer.message : null, isOffer: offer.pending, send: offer.send };
}

// Level 1 counts its own questions; in a sale the server says when it is time to decide.
function awaitingDecision(attempt: AttemptView) {
  return attempt.sale ? attempt.sale.gate === "decide" : levelOneConversation(attempt).closed;
}

// The browser sends the message the seller will read; the server judges only which button was pressed.
function decisionModel(
  { session, submitGate }: ArenaChatProps["controller"],
  icpCriteria: IcpCriteria | null,
) {
  const { attempt } = session;
  if (attempt.status !== "active" || !awaitingDecision(attempt))
    return null;
  const reason = decisionPrompt(attempt);
  return {
    prompt: LEVEL_ONE_DECISION_PROMPTS[reason],
    // Only a field that is gone with a criterion still open needs an explanation on screen.
    explained: reason === "outOfQuestions",
    onDecide: (decision: LevelOneDecision) =>
      void submitGate(
        decision,
        decisionMessage(decision, { checklist: attempt.checklist, icpCriteria, levelId: attempt.levelId }),
      ),
  };
}

function decisionPrompt({ levelId, checklist }: AttemptView) {
  if (levelId === 5) return "unaided";
  return checklist.some((item) => item.state === "pending") ? "outOfQuestions" : "answered";
}

// The time is a message of the seller: the server finds the slot by the label inside it.
function meetingModel({ session, lead, submitGate }: ArenaChatProps["controller"]) {
  const { status, sale } = session.attempt;
  if (status !== "active" || sale?.gate !== "schedule" || !sale.slots) return null;
  return {
    slots: sale.slots,
    onChoose: (label: string) => void submitGate("schedule", buildMeetingMessage({ leadName: lead?.name, label })),
  };
}

function ArenaPanels({
  chat,
  crm,
  icpCriteria,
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
  sale,
}: {
  chat: React.ReactNode;
  crm: React.ReactNode;
  icpCriteria: IcpCriteria | null;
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
  sale: AttemptSale | null;
}) {
  if (!level.crmRequired)
    return (
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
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
          sale={sale}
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
        <TabsTrigger value="sale">CRM e empresa</TabsTrigger>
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
          value="sale"
          className="data-[state=inactive]:hidden lg:data-[state=inactive]:block"
        >
          <Tabs defaultValue="crm" className="min-w-0 gap-4">
            <TabsList variant="segmented" aria-label="Informações da venda">
              <TabsTrigger value="crm">CRM</TabsTrigger>
              <TabsTrigger value="company">Dicas</TabsTrigger>
            </TabsList>
            <TabsContent value="crm">{crm}</TabsContent>
            <TabsContent value="company">
              <CompanyPanel icpCriteria={icpCriteria} negotiation={negotiation} />
            </TabsContent>
          </Tabs>
        </TabsContent>
      </div>
    </Tabs>
  );
}

const PAUSED_ALERT_TEXT = "O relógio pausa enquanto o lead responde.";

// Only Level 1 says how many questions are left.
function visibleQuestionsLeft(attempt: AttemptView) {
  if (attempt.levelId !== 1 || attempt.status !== "active") return null;
  const conversation = levelOneConversation(attempt);
  return conversation.closed ? null : questionsLeft(conversation);
}

// The criteria leave the screen with the profile moment; a level without moments is always at it.
function inProfile({ sale }: AttemptView) {
  return !sale || sale.moment === "profile";
}

// The attempt receives its checklist with the lead's first message, so the panel shows the company's criteria until then.
function visibleChecklist(
  attempt: AttemptView,
  icpCriteria: IcpCriteria | null,
  reading: boolean,
) {
  // The negotiation shows its stages instead of a checklist, and Level 5 marks nothing.
  if (attempt.levelId === 3 || attempt.levelId === 5) return [];
  if (needsLeadOpening(attempt))
    return attempt.levelId === 2 ? [] : buildPendingChecklist(icpCriteria);
  return attempt.status === "active" || reading
    ? hideVerdicts(attempt.checklist)
    : attempt.checklist;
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
  sale,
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
  sale?: AttemptSale | null;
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
            sale={sale ?? null}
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
  sale: AttemptSale | null;
};

// Each level brings its own support. The first match returns, so a new level adds a branch, not a nested ternary.
function SupportBody(props: SupportBodyProps) {
  const { level, phase, leadName, ideas } = props;
  if (level.id === 2)
    return <DiagnosisPanel leadName={leadName} phase={phase} diagnosis={levelTwoDiagnosis(props.diagnosis, phase)} ideas={ideas} />;
  if (level.id === 3)
    return <NegotiationPanel leadName={leadName} phase={phase} negotiation={props.negotiation} ideas={ideas} />;
  if (level.id === 4) return <SalePanel {...props} />;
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
