"use client";

import { useId, type ReactNode } from "react";
import Image from "next/image";
import { ArrowRight, CircleCheck, CirclePause, CircleX, Info, LoaderCircle, LockKeyhole, MessageCircleX, ShieldAlert, TimerOff, Trophy, UserRound, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ChecklistItem } from "@/components/simulation/level-one-checklist";
import { NegotiationReview } from "@/components/simulation/negotiation-review";
import { saleAdvice, saleExpiredText, SaleReview } from "@/components/simulation/sale-review";
import { Progress } from "@/components/ui/progress";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVELS, NEXT_LEVEL_GOALS } from "@/constants/levels";
import { LEVEL_ZERO_CARD_LABELS, LEVEL_ZERO_FLASHCARDS } from "@/constants/level-zero";
import { SIMULATOR_MODULES } from "@/constants/simulator-modules";
import { lowerInitial } from "@/helpers/game/level-one-progress";
import { leadRef } from "@/helpers/game/level-three-progress";
import { startsUpper } from "@/helpers/game/level-two-progress";
import { leadAvatarIdForPersona } from "@/helpers/game/personas";
import { getSimulationOutcome, listMissingCriteria } from "@/helpers/simulation/outcome";
import { cn } from "@/lib/utils";
import type { UserJourney } from "@/types/domain";
import type { AttemptNegotiation, AttemptView } from "@/types/simulation";

type ResultOutcome = NonNullable<ReturnType<typeof getSimulationOutcome>>;
type SimulationResultProps = {
  attempt: AttemptView;
  journey: UserJourney;
  feedback: string;
  pending: boolean;
  onContinue: () => void;
  onRestart?: () => void;
  onViewConversation: () => void;
  onReviewFoundations?: (origin?: HTMLElement) => void;
  backAction?: ReactNode;
};
type ResultContent = {
  title: string;
  description: string;
  continueLabel: string;
  Icon: LucideIcon;
  tone: keyof typeof RESULT_TONES;
};

const RESULT_TONES = {
  success: "bg-success/10 [&_svg]:text-success",
  warning: "bg-primary/20 [&_svg]:text-warning",
  neutral: "bg-muted [&_svg]:text-muted-foreground",
  destructive: "bg-destructive/10 [&_svg]:text-destructive",
};

const RESULT_CONTENT: Record<ResultOutcome["kind"], ResultContent> = {
  won: {
    title: "Você venceu esta simulação", description: "O desafio deste nível está liberado.",
    continueLabel: "Ir para o desafio", Icon: CircleCheck, tone: "success",
  },
  loss: {
    title: "A conversa terminou. Vamos revisar?", description: "Veja abaixo o que ajustar na próxima conversa.",
    continueLabel: "Tentar novamente", Icon: MessageCircleX, tone: "destructive",
  },
  boss_loss: {
    title: "Ainda não foi desta vez", description: "Vença duas simulações seguidas para tentar o desafio de novo.",
    continueLabel: "Voltar à simulação", Icon: LockKeyhole, tone: "warning",
  },
  recovery: {
    title: "Falta pouco para voltar ao desafio", description: "Você venceu esta simulação. Vença também a próxima.",
    continueLabel: "Próxima simulação", Icon: LockKeyhole, tone: "warning",
  },
  level_complete: {
    title: "Você concluiu este nível", description: "O desafio e a conclusão do nível foram confirmados na sua jornada.",
    continueLabel: "Continuar", Icon: CircleCheck, tone: "success",
  },
  track_complete: {
    title: "Do primeiro contato ao próximo passo", description: "Você concluiu o desafio final da trilha. Continue praticando ou retome os fundamentos.",
    continueLabel: "Revisar o Nível 5", Icon: Trophy, tone: "success",
  },
  attempt_complete: {
    title: "Tentativa concluída", description: "Confira o feedback e continue de onde parou.",
    continueLabel: "Continuar", Icon: CircleCheck, tone: "neutral",
  },
  abandoned: {
    title: "Esta tentativa foi interrompida", description: "Confira a conversa e continue de onde parou.",
    continueLabel: "Continuar", Icon: CirclePause, tone: "neutral",
  },
};

export function SimulationResult(props: SimulationResultProps) {
  const titleId = useId();
  const outcome = getSimulationOutcome(props.attempt, props.journey);
  if (!outcome) return null;
  const content = resultContent(outcome, props.attempt);
  const next = nextStep(outcome, props.attempt);

  // The card grows with its content, so what the lead answered never hides behind an inner scroll.
  return <Card variant="lesson" role="region" aria-labelledby={titleId} aria-busy={props.pending} className="h-auto min-h-(--simulation-panel-height)">
    <CardContent>
      <ResultHeader titleId={titleId} content={content} outcome={outcome} attempt={props.attempt} />
      <div className="mx-auto flex w-full max-w-232 flex-col gap-4 px-(--card-spacing)">
        <ConversationReview attempt={props.attempt} feedback={props.feedback} />
        {next && <p className="rounded-lg bg-accent px-5 py-3.5 text-sm leading-relaxed text-accent-foreground">{next}</p>}
      </div>
    </CardContent>
    <ResultActions props={props} outcome={outcome} continueLabel={content.continueLabel} />
  </Card>;
}

function resultContent(outcome: ResultOutcome, attempt: AttemptView): ResultContent {
  const content = RESULT_CONTENT[outcome.kind];
  if (outcome.kind === "won" && !outcome.bossUnlocked) {
    return outcome.practice
      ? { ...content, description: practiceDescription(outcome.practice.remaining), continueLabel: "Próxima simulação" }
      : { ...content, description: "Confira o feedback e continue de onde parou.", continueLabel: "Continuar" };
  }
  if (outcome.kind === "level_complete") {
    const title = `Você concluiu o Nível ${attempt.levelId}`;
    if (outcome.nextLevel === null) return { ...content, title };
    return { ...content, title, description: `O ${LEVELS[outcome.nextLevel].title} está liberado.`, continueLabel: `Ir para o Nível ${outcome.nextLevel}` };
  }
  return content;
}

function practiceDescription(remaining: number) {
  return remaining === 1 ? "Falta 1 vitória para liberar o desafio." : `Faltam ${remaining} vitórias para liberar o desafio.`;
}

function nextStep(outcome: ResultOutcome, attempt: AttemptView) {
  if (outcome.nextLevel !== null) return NEXT_LEVEL_GOALS[outcome.nextLevel] ?? LEVELS[outcome.nextLevel].objective;
  if (outcome.kind !== "loss" && outcome.kind !== "boss_loss") return null;
  const level = LEVELS[attempt.levelId];
  return `Na próxima conversa: ${saleAdvice(attempt) ?? lowerInitial(level.briefing?.expectedBehavior ?? level.objective)}`;
}

function ResultHeader({ titleId, content, outcome, attempt }: { titleId: string; content: ResultContent; outcome: ResultOutcome; attempt: AttemptView }) {
  const finished = outcome.kind === "level_complete" || outcome.kind === "track_complete";
  const illustration = finished ? SIMULATOR_MODULES.find(({ levelId }) => levelId === attempt.levelId)?.illustration : undefined;
  return <div className="flex flex-col items-center gap-2 px-(--card-spacing) pt-8 pb-6 text-center">
    {illustration
      ? <Image src={illustration} alt="" width={96} height={96} className="mb-2 size-24 object-contain" />
      : <div className={cn("mb-2 flex size-14 items-center justify-center rounded-lg", RESULT_TONES[content.tone])}><content.Icon aria-hidden="true" className="size-6" /></div>}
    <h2 id={titleId} aria-live="polite" className="font-heading text-2xl font-semibold text-balance sm:text-[28px] sm:leading-tight">{content.title}</h2>
    <p className="max-w-lg text-base leading-relaxed text-pretty text-muted-foreground">{content.description}</p>
    {outcome.recovery && <WinProgress progress={outcome.recovery} label={`${outcome.recovery.wins} de ${outcome.recovery.required} vitórias seguidas`} ariaLabel="Recuperação do desafio" />}
    {outcome.practice && <WinProgress progress={outcome.practice} label={`${outcome.practice.wins} de ${outcome.practice.required} simulações vencidas`} ariaLabel="Simulações para liberar o desafio" />}
  </div>;
}

function WinProgress({ progress, label, ariaLabel }: { progress: { wins: number; required: number }; label: string; ariaLabel: string }) {
  return <div className="mt-2 flex w-full max-w-80 flex-col gap-2">
    <Progress tone="primary" value={progress.wins / progress.required * 100} aria-label={ariaLabel} aria-valuetext={label} />
    <p className="text-sm text-muted-foreground">{label}</p>
  </div>;
}

function ConversationReview({ attempt, feedback }: { attempt: AttemptView; feedback: string }) {
  if (attempt.levelId === 2) return <DiagnosisReview attempt={attempt} />;
  if (attempt.levelId === 3 && attempt.negotiation) return <NegotiationOutcome attempt={attempt} negotiation={attempt.negotiation} />;
  if (attempt.sale) return <SaleOutcome attempt={attempt} feedback={feedback} />;
  const reviewed = attempt.checklist.length > 0;
  // The time-expired alert already points to the criteria below.
  const explainedByAlert = reviewed && attempt.terminationReason === "time_expired" && !feedback.trim();
  return <div role="region" aria-label="Avaliação da tentativa" className="flex min-w-0 flex-col divide-y rounded-lg border *:px-5 *:py-4">
    <LeadSummary lead={attempt.lead} decision={decisionFor(attempt)} />
    <div className="flex min-w-0 flex-col gap-4">
      <TerminationCause attempt={attempt} reviewed={reviewed} />
      {!explainedByAlert && <AttemptFeedback feedback={feedback} reviewed={reviewed} />}
      {reviewed && <CriteriaAnswers attempt={attempt} />}
      {reviewed && <AttentionPoints points={attentionPoints(attempt)} />}
    </div>
    <DiscTip disc={attempt.lead?.disc ?? null} />
  </div>;
}

// Level 2 has no criteria to tick: the review is the written diagnosis, set against what the lead said.
function DiagnosisReview({ attempt }: { attempt: AttemptView }) {
  const result = attempt.diagnosis?.result ?? null;
  return <ReviewShell attempt={attempt}>
    {attempt.status === "game_over" && attempt.diagnosis?.notice && <Alert variant="destructive"><CircleX aria-hidden="true" /><AlertDescription>{attempt.diagnosis.notice}</AlertDescription></Alert>}
    {result && <WrittenDiagnosis result={result} />}
  </ReviewShell>;
}

// The frame shared by the review of the conversation's levels: the lead, the cause of the end and the DiSC tip.
function ReviewShell({ attempt, decision = null, children }: { attempt: AttemptView; decision?: ReturnType<typeof decisionFor>; children: ReactNode }) {
  return <div role="region" aria-label="Avaliação da tentativa" className="flex min-w-0 flex-col divide-y rounded-lg border *:px-5 *:py-4">
    <LeadSummary lead={attempt.lead} decision={decision} />
    <div className="flex min-w-0 flex-col gap-5">
      <TerminationCause attempt={attempt} reviewed={attempt.checklist.length > 0} />
      {children}
    </div>
    <DiscTip disc={attempt.lead?.disc ?? null} />
  </div>;
}

// Level 3 has no criteria to tick: the review is the case itself, set against what the seller wrote.
function NegotiationOutcome({ attempt, negotiation }: { attempt: AttemptView; negotiation: AttemptNegotiation }) {
  return <ReviewShell attempt={attempt}>
    <NegotiationReview attempt={attempt} negotiation={negotiation} />
  </ReviewShell>;
}

function SaleOutcome({ attempt, feedback }: { attempt: AttemptView; feedback: string }) {
  return <ReviewShell attempt={attempt} decision={decisionFor(attempt)}>
    <SaleReview attempt={attempt} feedback={feedback} profile={<>
      <CriteriaAnswers attempt={attempt} />
      <AttentionPoints points={attentionPoints(attempt)} heading="h4" />
    </>} />
  </ReviewShell>;
}

type WrittenDiagnosisResult = NonNullable<NonNullable<AttemptView["diagnosis"]>["result"]>;

function WrittenDiagnosis({ result }: { result: WrittenDiagnosisResult }) {
  return <section aria-label="Diagnóstico escrito" className="flex min-w-0 flex-col gap-5">
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3 className="text-sm font-semibold">Do que o lead precisava</h3>
      <p className="text-sm leading-relaxed">{startsUpper(result.need)}</p>
      <p className="text-sm leading-relaxed text-muted-foreground">{startsUpper(result.reason)}</p>
    </div>
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className="text-sm font-semibold">Seu diagnóstico</h3>
      <p className="text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{result.diagnosis}</p>
      <ul aria-label="Apoios do diagnóstico" className="flex flex-col gap-3">
        {result.supports.map((support, index) => <li key={`${index}-${support.diagnosisQuote}`} className="flex min-w-0 flex-col gap-1 border-l-2 pl-3 text-sm leading-relaxed">
          <p className="[overflow-wrap:anywhere]">“{support.diagnosisQuote}”</p>
          <p className="text-muted-foreground [overflow-wrap:anywhere]">O lead disse: “{support.leadQuote}”</p>
        </li>)}
      </ul>
    </div>
    {result.missed.length > 0 && <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-semibold">Pistas que faltaram</h3>
      <ul aria-label="Pistas que faltaram" className="flex list-disc flex-col gap-1 pl-4 text-sm leading-relaxed text-muted-foreground">
        {result.missed.map((fact) => <li key={fact}>{fact}</li>)}
      </ul>
    </div>}
    {result.comment && <p className="text-sm leading-relaxed text-muted-foreground">{result.comment}</p>}
  </section>;
}

// Every button press is recorded as evidence, so the badge survives a reload and shows the wrong decisions too.
function decisionFor(attempt: AttemptView) {
  const observed = new Set(attempt.observedCriteria);
  if (observed.has("n1.decision-disqualify")) return { label: "Você desqualificou o lead", Icon: CircleX };
  return observed.has("n1.decision-qualify") ? { label: "Você qualificou o lead", Icon: CircleCheck } : null;
}

function LeadSummary({ lead, decision }: { lead: AttemptView["lead"]; decision: ReturnType<typeof decisionFor> | null }) {
  if (!lead && !decision) return null;
  const avatarId = lead ? leadAvatarIdForPersona(lead) : null;
  return <div className="flex flex-wrap items-center gap-3">
    {lead && <>
      <Avatar>{avatarId && <AvatarImage src={`/illustrations/avatars/${avatarId}.webp`} alt="" />}<AvatarFallback><UserRound /></AvatarFallback></Avatar>
      <div className="flex min-w-0 flex-1 basis-44 flex-col"><p className="text-sm font-semibold">{lead.name}</p>{lead.role && <p className="text-sm text-muted-foreground">{lead.role}</p>}</div>
    </>}
    {decision && <Badge variant="outline"><decision.Icon aria-hidden="true" />{decision.label}</Badge>}
  </div>;
}

function CriteriaAnswers({ attempt }: { attempt: AttemptView }) {
  return <ul aria-label="O que o lead respondeu" className="grid gap-x-10 gap-y-4 sm:grid-cols-2">{attempt.checklist.map((item) => <ChecklistItem key={item.id} item={item} />)}</ul>;
}

function times(count: number) {
  return count === 1 ? "1 vez" : `${count} vezes`;
}

function attentionPoints({ levelId, sale, decisionNotices }: AttemptView) {
  return (levelId === 1 || sale) && decisionNotices ? decisionPoints(decisionNotices) : [];
}

function decisionPoints(notices: NonNullable<AttemptView["decisionNotices"]>) {
  return notices.incomplete > 0
    ? [`Você decidiu cedo demais ${times(notices.incomplete)}. Antes de decidir, descubra todos os critérios.`]
    : [];
}

function AttentionPoints({ points, heading: Heading = "h3" }: { points: string[]; heading?: "h3" | "h4" }) {
  const headingId = useId();
  if (points.length === 0) return null;
  return <div className="flex min-w-0 flex-col gap-2">
    <Heading id={headingId} className="text-sm font-semibold">Pontos de atenção</Heading>
    <ul aria-labelledby={headingId} className="flex list-disc flex-col gap-1 pl-4 text-sm leading-relaxed text-muted-foreground">{points.map((point) => <li key={point}>{point}</li>)}</ul>
  </div>;
}

function AttemptFeedback({ feedback, reviewed }: { feedback: string; reviewed: boolean }) {
  if (feedback.trim()) return <p className="text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{feedback}</p>;
  if (reviewed) return <p className="text-sm leading-relaxed">Confira abaixo o que o lead respondeu e o que faltou confirmar.</p>;
  return <Alert role="status"><Info aria-hidden="true" /><AlertTitle>Feedback indisponível</AlertTitle><AlertDescription>O feedback desta tentativa não está disponível. Você ainda pode consultar a conversa.</AlertDescription></Alert>;
}

function TerminationCause({ attempt, reviewed }: { attempt: AttemptView; reviewed: boolean }) {
  if (attempt.terminationReason === "prompt_injection") {
    return <Alert variant="destructive"><ShieldAlert aria-hidden="true" /><AlertTitle>Encerrada por tentativa de manipulação</AlertTitle><AlertDescription>A mensagem tentou alterar as regras da simulação. Na próxima tentativa, conduza a conversa só com a abordagem comercial.</AlertDescription></Alert>;
  }
  if (attempt.terminationReason !== "time_expired") return null;
  const text = expiredText(attempt, reviewed);
  return <Alert variant="destructive"><TimerOff aria-hidden="true" /><AlertTitle>O tempo do desafio acabou</AlertTitle><AlertDescription>
    {text ? <p>{text}</p> : <>
      <p>Estes pontos ficaram em aberto:</p>
      <ul className="flex list-disc flex-col gap-1 pl-4">{listMissingCriteria(attempt).map((id) => <li key={id}>{ANALYTICS_GAP_LABELS[id]}</li>)}</ul>
    </>}
  </AlertDescription></Alert>;
}

// null when only the list of missing criteria can tell it.
function expiredText(attempt: AttemptView, reviewed: boolean) {
  if (attempt.levelId === 2) return "O diagnóstico não foi enviado a tempo.";
  if (attempt.levelId === 3 && attempt.negotiation) return `Não deu tempo de convencer ${leadRef(attempt.lead?.name)}.`;
  return saleExpiredText(attempt) ?? (reviewed ? expiredReviewText(attempt) : null);
}

function expiredReviewText(attempt: AttemptView) {
  const hasOpenCriteria = attempt.checklist.some((item) => item.state === "pending");
  return hasOpenCriteria
    ? "Faltou confirmar com o lead os critérios marcados abaixo com um círculo vazio."
    : "As respostas do lead já bastavam para decidir. Faltou qualificar ou desqualificar o lead.";
}

function DiscTip({ disc }: { disc: NonNullable<AttemptView["lead"]>["disc"] }) {
  if (!disc) return null;
  const cardId = `disc-${disc.toLowerCase()}`;
  return <div className="flex items-start gap-3 text-[13px] leading-5">
    <Badge variant="outline">{disc}</Badge>
    <div className="flex min-w-0 flex-col">
      <p className="font-medium">Perfil <span>{LEVEL_ZERO_CARD_LABELS[cardId].title}</span></p>
      <p className="text-muted-foreground">{LEVEL_ZERO_FLASHCARDS.find(({ id }) => id === cardId)?.answer}</p>
    </div>
  </div>;
}

function ResultActions({ props, outcome, continueLabel }: { props: SimulationResultProps; outcome: ResultOutcome; continueLabel: string }) {
  return <CardFooter className="mx-auto w-full max-w-232 flex-col-reverse items-stretch border-0 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      {props.backAction}
      <Button variant="outline" onClick={props.onViewConversation}>Ver conversa</Button>
      {props.attempt.status === "completed" && props.attempt.phase === "simulation" && props.onRestart && <Button variant="ghost" disabled={props.pending} onClick={props.onRestart}>Repetir simulação</Button>}
      {outcome.kind === "track_complete" && props.onReviewFoundations && <Button variant="ghost" disabled={props.pending} onClick={(event) => props.onReviewFoundations?.(event.currentTarget)}>Revisar fundamentos</Button>}
    </div>
    <Button disabled={props.pending} onClick={props.onContinue}>{continueLabel}{props.pending ? <LoaderCircle aria-hidden="true" data-icon="inline-end" className="animate-spin motion-reduce:animate-none" /> : <ArrowRight aria-hidden="true" data-icon="inline-end" />}</Button>
  </CardFooter>;
}
