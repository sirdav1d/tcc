"use client";

import { useId, type ReactNode } from "react";
import { ArrowRight, Check, CircleCheck, CirclePause, Info, LoaderCircle, LockKeyhole, MessageCircleX, ShieldAlert, TimerOff, Trophy, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { SimulationScrollContent } from "@/components/simulation/simulation-scroll-content";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ANALYTICS_GAP_LABELS } from "@/constants/analytics";
import { LEVELS } from "@/constants/levels";
import { LEVEL_ZERO_CARD_LABELS } from "@/constants/level-zero";
import { getSimulationOutcome, listMissingCriteria } from "@/helpers/simulation/outcome";
import { cn } from "@/lib/utils";
import type { UserJourney } from "@/types/domain";
import type { AttemptView } from "@/types/simulation";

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
  badge: string;
  title: string;
  description: string;
  continueLabel: string;
  Icon: LucideIcon;
  tone: "success" | "warning" | "neutral" | "destructive";
  badgeVariant: "success" | "warning" | "destructive" | "outline";
};

const RESULT_CONTENT: Record<ResultOutcome["kind"], ResultContent> = {
  won: {
    badge: "DESAFIO LIBERADO", title: "Simulação concluída.",
    description: "Você concluiu esta simulação. O desafio do nível está disponível para colocar seus critérios à prova.",
    continueLabel: "Avançar", Icon: CircleCheck, tone: "success", badgeVariant: "success",
  },
  loss: {
    badge: "TENTATIVA ENCERRADA", title: "A conversa terminou. Vamos revisar?",
    description: "Esta tentativa foi encerrada. Use o feedback para ajustar a próxima abordagem.",
    continueLabel: "Tentar novamente", Icon: MessageCircleX, tone: "destructive", badgeVariant: "destructive",
  },
  boss_loss: {
    badge: "DESAFIO ENCERRADO", title: "Recupere a consistência antes de voltar.",
    description: "O desafio foi encerrado. Retome as simulações do mesmo nível e acompanhe a sequência de recuperação.",
    continueLabel: "Voltar à simulação", Icon: LockKeyhole, tone: "warning", badgeVariant: "warning",
  },
  recovery: {
    badge: "DESAFIO BLOQUEADO", title: "Continue a sequência para voltar ao desafio.",
    description: "Você concluiu uma simulação de recuperação. Mantenha a consistência na próxima tentativa.",
    continueLabel: "Continuar recuperação", Icon: LockKeyhole, tone: "warning", badgeVariant: "warning",
  },
  level_complete: {
    badge: "NÍVEL CONCLUÍDO", title: "Você concluiu este nível.",
    description: "O desafio e a conclusão do nível foram confirmados na sua jornada.",
    continueLabel: "Avançar", Icon: CircleCheck, tone: "success", badgeVariant: "success",
  },
  track_complete: {
    badge: "TRILHA CONCLUÍDA", title: "Do primeiro contato ao próximo passo.",
    description: "Você concluiu o desafio final da trilha. Continue praticando ou retome os fundamentos.",
    continueLabel: "Revisar o Nível 5", Icon: Trophy, tone: "success", badgeVariant: "success",
  },
  attempt_complete: {
    badge: "TENTATIVA CONCLUÍDA", title: "Tentativa concluída.",
    description: "Confira o feedback desta tentativa e continue a partir da etapa confirmada na sua jornada.",
    continueLabel: "Continuar", Icon: CircleCheck, tone: "neutral", badgeVariant: "outline",
  },
  abandoned: {
    badge: "TENTATIVA INTERROMPIDA", title: "Esta tentativa foi interrompida.",
    description: "Confira a conversa e continue a partir da etapa atual da sua jornada.",
    continueLabel: "Continuar", Icon: CirclePause, tone: "neutral", badgeVariant: "outline",
  },
};

const RESULT_TONES = {
  success: "bg-success/10 [&_svg]:text-success",
  warning: "bg-primary/20 [&_svg]:text-warning",
  neutral: "bg-muted [&_svg]:text-muted-foreground",
  destructive: "bg-destructive/10 [&_svg]:text-destructive",
};

export function SimulationResult(props: SimulationResultProps) {
  const titleId = useId();
  const outcome = getSimulationOutcome(props.attempt, props.journey);
  if (!outcome) return null;
  const content = resultContent(outcome, props.attempt);

  return <Card variant="simulation-summary" role="region" aria-labelledby={titleId} aria-busy={props.pending}>
    <CardHeader>
      <div className="flex flex-wrap items-center gap-4">
        <div className={cn("flex size-13 items-center justify-center rounded-lg", RESULT_TONES[content.tone])}><content.Icon aria-hidden="true" className="size-6" /></div>
        <Badge className="text-[11px]" variant={content.badgeVariant}>{content.badge}</Badge>
      </div>
      <CardTitle><h2 id={titleId} aria-live="polite" className="text-2xl leading-tight font-semibold sm:text-[34px]">{content.title}</h2></CardTitle>
      <CardDescription>{content.description}</CardDescription>
    </CardHeader>
    <SimulationScrollContent label="Avaliação da tentativa" className="gap-6">
      <div className="grid gap-6 py-6 sm:grid-cols-2 sm:gap-8">
        <div className="flex min-w-0 flex-col gap-2"><h3 className="text-sm font-semibold">Feedback da tentativa</h3><AttemptFeedback feedback={props.feedback} /></div>
        <div className="flex min-w-0 flex-col gap-2"><h3 className="text-sm font-semibold">Próximo passo</h3><p className="text-sm leading-relaxed text-muted-foreground">{nextStep(outcome, props.attempt)}</p></div>
      </div>
      <Separator />
      <TerminationCause attempt={props.attempt} />
      {props.attempt.lead && <LeadProfile lead={props.attempt.lead} />}
      {outcome.recovery && <RecoveryProgress progress={outcome.recovery} />}
    </SimulationScrollContent>
    <ResultActions props={props} outcome={outcome} continueLabel={content.continueLabel} />
  </Card>;
}

function resultContent(outcome: ResultOutcome, attempt: AttemptView) {
  const content = RESULT_CONTENT[outcome.kind];
  if (outcome.kind === "won" && !outcome.bossUnlocked) {
    return { ...content, badge: "SIMULAÇÃO CONCLUÍDA", description: "A simulação foi concluída. Continue a partir da etapa atual da jornada.", continueLabel: "Continuar" };
  }
  if (outcome.kind === "level_complete") {
    return { ...content, title: `Você concluiu o Nível ${attempt.levelId}.`, description: outcome.nextLevel === null ? content.description : `O desafio foi concluído e a jornada avançou para ${LEVELS[outcome.nextLevel].title}.` };
  }
  return content;
}

function nextStep(outcome: ResultOutcome, attempt: AttemptView) {
  if (outcome.nextLevel !== null) return LEVELS[outcome.nextLevel].objective;
  const level = LEVELS[attempt.levelId];
  if (outcome.bossUnlocked) return level.boss?.successSignal ?? level.objective;
  return level.briefing?.expectedBehavior ?? level.objective;
}

function AttemptFeedback({ feedback }: { feedback: string }) {
  if (feedback.trim()) return <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{feedback}</p>;
  return <Alert role="status"><Info aria-hidden="true" /><AlertTitle>Feedback indisponível</AlertTitle><AlertDescription>O feedback desta tentativa não está disponível. Você ainda pode consultar a conversa.</AlertDescription></Alert>;
}

function TerminationCause({ attempt }: { attempt: AttemptView }) {
  if (attempt.terminationReason === "prompt_injection") {
    return <Alert variant="destructive"><ShieldAlert aria-hidden="true" /><AlertTitle>Encerrada por tentativa de manipulação</AlertTitle><AlertDescription>A mensagem tentou alterar as regras da simulação. Na próxima tentativa, conduza a conversa só com a abordagem comercial.</AlertDescription></Alert>;
  }
  if (attempt.terminationReason !== "time_expired") return null;
  return <Alert variant="destructive"><TimerOff aria-hidden="true" /><AlertTitle>O tempo do desafio acabou</AlertTitle><AlertDescription>
    <p>Estes critérios ainda não tinham sido cumpridos.</p>
    <ul className="flex list-disc flex-col gap-1 pl-4">{listMissingCriteria(attempt).map((id) => <li key={id}>{ANALYTICS_GAP_LABELS[id]}</li>)}</ul>
  </AlertDescription></Alert>;
}

function LeadProfile({ lead }: { lead: NonNullable<AttemptView["lead"]> }) {
  const { disc } = lead;
  if (!disc) return null;
  return <div className="flex min-w-0 flex-col gap-2">
    <h3 className="text-sm font-semibold">Perfil do lead</h3>
    <p className="text-sm leading-relaxed text-muted-foreground">{lead.name} · {lead.role}</p>
    <p className="flex items-center gap-2 text-sm leading-relaxed text-muted-foreground"><Badge variant="outline">{disc}</Badge>{LEVEL_ZERO_CARD_LABELS[`disc-${disc.toLowerCase()}`].title}</p>
  </div>;
}

function RecoveryProgress({ progress }: { progress: NonNullable<ResultOutcome["recovery"]> }) {
  const label = `${progress.wins} de ${progress.required} vitórias consecutivas`;
  return <div className="flex max-w-sm flex-col gap-3">
    <div className="flex flex-wrap items-center gap-3">
      <div aria-hidden="true" className="flex gap-2">{Array.from({ length: progress.required }, (_, index) => <span key={index} className={cn("flex size-8 items-center justify-center rounded-full border text-xs", index < progress.wins && "border-success text-success [&_svg]:text-success")}>
        {index < progress.wins ? <Check className="size-4" /> : index + 1}
      </span>)}</div>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
    <Progress tone="primary" value={progress.wins / progress.required * 100} aria-label="Recuperação do desafio" aria-valuetext={label} />
  </div>;
}

function ResultActions({ props, outcome, continueLabel }: { props: SimulationResultProps; outcome: ResultOutcome; continueLabel: string }) {
  return <CardFooter className="flex-col-reverse items-stretch border-0 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      {props.backAction}
      <Button variant="outline" onClick={props.onViewConversation}>Ver conversa</Button>
      {props.attempt.status === "completed" && props.attempt.phase === "simulation" && props.onRestart && <Button variant="ghost" disabled={props.pending} onClick={props.onRestart}>Repetir simulação</Button>}
      {outcome.kind === "track_complete" && props.onReviewFoundations && <Button variant="ghost" disabled={props.pending} onClick={(event) => props.onReviewFoundations?.(event.currentTarget)}>Revisar fundamentos</Button>}
    </div>
    <Button disabled={props.pending} onClick={props.onContinue}>{continueLabel}{props.pending ? <LoaderCircle aria-hidden="true" data-icon="inline-end" className="animate-spin motion-reduce:animate-none" /> : <ArrowRight aria-hidden="true" data-icon="inline-end" />}</Button>
  </CardFooter>;
}
