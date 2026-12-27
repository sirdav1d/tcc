import { useId, type ReactNode } from "react";
import { CircleAlert, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { StageList } from "@/components/simulation/diagnosis-panel";
import { NegotiationReview } from "@/components/simulation/negotiation-review";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DIAGNOSIS_STAGES, LEVEL_COMPLETION_FEEDBACK } from "@/constants/pedagogy";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import { reportRefusal } from "@/helpers/game/level-five-progress";
import { criterionView, lowerInitial } from "@/helpers/game/level-one-progress";
import { leadRef } from "@/helpers/game/level-three-progress";
import { startsUpper } from "@/helpers/game/level-two-progress";
import { cn } from "@/lib/utils";
import type { CrmFieldReview, NegotiationMistake } from "@/types/pedagogy";
import type { AttemptDiagnosis, AttemptHandoff, AttemptView } from "@/types/simulation";

// The review of a sale tells the match in the order it was played, one part for each moment it reached. `profile` is what the lead
// answered about the criteria, shown as at Level 1.
export function SaleReview({ attempt, feedback, profile }: { attempt: AttemptView; feedback: string; profile: ReactNode }) {
  const { diagnosis, negotiation, sale, status, terminationReason } = attempt;
  const lead = leadRef(attempt.lead?.name);
  const verdict = profileVerdict(attempt, feedback);
  const moment = sale?.moment;
  const handedOver = sale?.handoff?.result && hasHandoff(sale.handoff.result) ? sale.handoff.result : null;
  const won = status === "completed" && moment !== "profile" ? LEVEL_COMPLETION_FEEDBACK[attempt.levelId] : null;
  return <div className="flex min-w-0 flex-col divide-y *:py-5 *:first:pt-0 *:last:pb-0">
    {won && <p className="text-sm leading-relaxed">{won}</p>}
    <MomentPart title="Perfil">
      {verdict && <p className="text-sm leading-relaxed">{verdict}</p>}
      {profile}
    </MomentPart>
    {diagnosis?.result && <MomentPart title="Problema">
      {status === "game_over" && moment === "problem" && !terminationReason && <p className="text-sm leading-relaxed">Suas perguntas acabaram antes de {lead} contar o problema inteiro.</p>}
      <ProblemFacts lead={lead} diagnosis={diagnosis} result={diagnosis.result} />
    </MomentPart>}
    {negotiation?.result && <MomentPart title="Proposta"><NegotiationReview attempt={attempt} negotiation={negotiation} heading="h4" /></MomentPart>}
    {handedOver && <MomentPart title="Passagem para o closer"><HandoffReview attempt={attempt} result={handedOver} /></MomentPart>}
  </div>;
}

function MomentPart({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-4">
    <h3 id={titleId} className="font-heading text-base font-semibold">{title}</h3>
    {children}
  </section>;
}

// The case has one fact for each stage. The view sends them together in `reason`, one line each, and apart only the ones the lead
// never told, in the order of the stages.
function ProblemFacts({ lead, diagnosis, result }: { lead: string; diagnosis: AttemptDiagnosis; result: NonNullable<AttemptDiagnosis["result"]> }) {
  const done = new Set(diagnosis.stages.filter((stage) => stage.done).map((stage) => stage.id));
  // A match from before the impact has two stages.
  const present = new Set(diagnosis.stages.map((stage) => stage.id));
  const stages = DIAGNOSIS_STAGES.filter(({ id }) => present.has(id));
  const facts = result.reason.split("\n");
  const factOf = (index: number) => (facts.length === stages.length ? facts[index] : undefined);
  const told = stages.flatMap(({ id, label }, index) => (done.has(id) ? [{ id, label: withFact(label, factOf(index)), done: true }] : []));
  const missing = stages.filter(({ id }) => !done.has(id)).map(({ id, label }, index) => ({ id, text: withFact(label, result.missed[index]) }));
  return <>
    {told.length > 0 && <div className="flex min-w-0 flex-col gap-2 text-sm leading-relaxed">
      <h4 className="font-semibold">O que {lead} contou</h4>
      <StageList label={`O que ${lead} contou`} stages={told} />
    </div>}
    {missing.length > 0 && <div className="flex min-w-0 flex-col gap-2 text-sm leading-relaxed">
      <h4 className="font-semibold">O que faltou descobrir</h4>
      <ul aria-label="O que faltou descobrir" className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
        {missing.map(({ id, text }) => <li key={id}>{text}</li>)}
      </ul>
    </div>}
  </>;
}

const CRM_VERDICTS: Record<CrmFieldReview["verdict"], { Icon: LucideIcon; iconClass: string; text: (lead: string) => string }> = {
  right: { Icon: CircleCheck, iconClass: "text-success", text: () => "Certo" },
  wrong: { Icon: CircleX, iconClass: "text-destructive", text: (lead) => `Não é o que ${lead} contou` },
  "not-said": { Icon: CircleAlert, iconClass: "text-warning", text: (lead) => `${startsUpper(lead)} não contou isso` },
};

type HandoffResult = NonNullable<AttemptHandoff["result"]>;

// The time may run out before the seller hands anything over. Every report comes with the CRM of the moment, and the meeting comes after it.
const hasHandoff = ({ crm, report }: HandoffResult) => crm.length > 0 || Boolean(report);

// Level 5: what the closer received. The attempt's CRM is the one that was checked, because it closes when the report is sent.
function HandoffReview({ attempt, result }: { attempt: AttemptView; result: HandoffResult }) {
  const lead = leadRef(attempt.lead?.name);
  const refusal = reportRefusal(attempt);
  return <div className="flex min-w-0 flex-col gap-5 text-sm leading-relaxed">
    {refusal && <Alert variant="destructive"><CircleX aria-hidden="true" /><AlertDescription>{refusal}</AlertDescription></Alert>}
    {result.crm.length > 0 && <div className="flex min-w-0 flex-col gap-2">
      <h4 className="font-semibold">CRM entregue ao closer</h4>
      <ul aria-label="CRM entregue ao closer" className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {result.crm.map(({ field, verdict }) => <CrmReviewItem key={field} label={getCrmFieldLabel(field, 5)} value={attempt.crm[field]} verdict={CRM_VERDICTS[verdict]} lead={lead} />)}
      </ul>
    </div>}
    {result.report && <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="font-semibold">Relatório enviado</h4>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{result.report}</p>
    </div>}
    {(result.meeting || result.wrongTimes > 0) && <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="font-semibold">Reunião com o closer</h4>
      {result.meeting && <p>{startsUpper(result.meeting)}</p>}
      {result.wrongTimes > 0 && <p className="text-muted-foreground">{wrongTimesText(result.wrongTimes, lead)}</p>}
    </div>}
  </div>;
}

function CrmReviewItem({ label, value, verdict: { Icon, iconClass, text }, lead }: { label: string; value: string; verdict: typeof CRM_VERDICTS["right"]; lead: string }) {
  return <li className="flex min-w-0 items-start gap-2.5">
    <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", iconClass)} />
    <div className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
      <span className="font-medium">{label}</span>
      <span>{value}</span>
      <span className="text-muted-foreground">{text(lead)}</span>
    </div>
  </li>;
}

function wrongTimesText(count: number, lead: string) {
  return count === 1 ? `Você marcou 1 horário em que ${lead} não podia.` : `Você marcou ${count} horários em que ${lead} não podia.`;
}

const withFact = (label: string, fact: string | undefined) => (fact ? `${label}: ${lowerInitial(fact)}` : label);

function decisionOf({ levelId, observedCriteria }: Pick<AttemptView, "levelId" | "observedCriteria">) {
  const observed = new Set(observedCriteria);
  const kind = (["qualify", "disqualify"] as const).find((decision) => observed.has(`n1.decision-${decision}`));
  return kind ? { kind, right: observed.has(`n${levelId}.fit-decision`) } : null;
}

// The server's words name the criterion that stood in the way even when the conversation never got to it, which the view does not tell. They
// are about the decision only when the match ended there.
function profileVerdict(attempt: AttemptView, feedback: string): string | null {
  const decision = decisionOf(attempt);
  if (!decision) return null;
  if (attempt.sale?.moment === "profile" && feedback.trim()) return feedback;
  const lead = leadRef(attempt.lead?.name);
  const { kind, right } = decision;
  if (right !== (kind === "qualify")) return `${obstacleOf(attempt, lead)} ${right ? `Desqualificar ${lead} foi a decisão certa.` : `A decisão certa era desqualificar ${lead}.`}`;
  if (!right) return `Nada impedia a empresa de atender ${lead}. A decisão certa era qualificar ${lead}.`;
  const open = attempt.checklist.some((item) => item.state === "pending");
  return open
    ? `Você não confirmou todos os critérios, mas qualificar ${lead} foi a decisão certa.`
    : `Nada impedia a empresa de atender ${lead}. Qualificar ${lead} foi a decisão certa.`;
}

function obstacleOf({ checklist }: AttemptView, lead: string): string {
  const blocking = checklist.find((item) => item.state === "verified-blocking");
  if (!blocking) return `${startsUpper(lead)} não atende a um critério que você não chegou a confirmar.`;
  const { title, limit } = criterionView(blocking);
  return limit ? `${limit}.` : `${startsUpper(lead)} não atende a este critério: ${lowerInitial(title)}.`;
}

// How far the conversation got when the time ran out. null in the profile, where the criteria tell it.
export function saleExpiredText({ sale, diagnosis, lead }: AttemptView): string | null {
  if (!sale || sale.moment === "profile") return null;
  const name = leadRef(lead?.name);
  if (sale.moment === "handoff") {
    return isReportApproved(sale.handoff)
      ? "Seu relatório foi aprovado. Faltou marcar a reunião com o closer."
      : `${startsUpper(name)} já tinha aceitado a proposta. Faltou um relatório aprovado para o closer.`;
  }
  if (sale.moment !== "problem") return `Não deu tempo de convencer ${name}.`;
  return diagnosis?.stages.every((stage) => stage.done)
    ? `${startsUpper(name)} já tinha contado o problema inteiro. Faltou enviar a proposta.`
    : `Não deu tempo de ${name} contar o problema inteiro.`;
}

// A refused report leaves its notice.
const isReportApproved = (handoff: AttemptHandoff | null | undefined) => Boolean(handoff?.result?.report) && !handoff?.notice;

const GRAVE_ADVICE: Partial<Record<NegotiationMistake["kind"], string>> = {
  "early-discount": "descubra o motivo real da objeção antes de oferecer desconto ao lead.",
  confrontation: "mostre ao lead que você entendeu a preocupação dele antes de responder à objeção.",
};

// What to do differently, by the way the match was lost. In the simulation a grave mistake only warns, so it is not what ended the match.
export function saleAdvice(attempt: AttemptView): string | null {
  const { sale, phase, terminationReason, negotiation } = attempt;
  if (!sale || terminationReason === "prompt_injection") return null;
  if (sale.moment === "handoff") {
    return terminationReason === "time_expired"
      ? "preencha o CRM durante a conversa, para sobrar tempo de escrever o relatório e marcar a reunião."
      : "releia a conversa e deixe no CRM e no relatório só o que o lead contou e a condição que vocês combinaram.";
  }
  if (terminationReason === "time_expired") return "faça perguntas curtas sobre o perfil e o problema, para sobrar tempo de responder à objeção.";
  if (sale.moment === "profile") {
    return decisionOf(attempt)?.kind === "disqualify"
      ? "só desqualifique o lead quando uma resposta dele não atender a um critério da empresa."
      : "compare cada resposta do lead com os critérios da empresa antes de qualificar o lead.";
  }
  if (sale.moment === "problem") return "use suas perguntas para descobrir três coisas: como é o dia a dia do lead, o que dá errado e o que isso prejudica na rotina dele.";
  const last = negotiation?.result?.mistakes.at(-1);
  const grave = phase === "boss" && last ? GRAVE_ADVICE[last.kind] : undefined;
  return grave ?? "descubra logo o motivo real da objeção e responda com a condição da empresa que resolve esse motivo.";
}
