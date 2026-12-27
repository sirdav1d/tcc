import { ArrowRight, Clock3, Lightbulb, LightbulbOff, PenLine, RotateCcw, TriangleAlert, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { BOSS_TIME_LIMIT_MINUTES } from "@/constants/game";
import { SIMULATOR_MODULES } from "@/constants/simulator-modules";
import { getUnlockProgress, recoveryProgress } from "@/helpers/simulation/outcome";
import type { LevelDefinition, UserJourney } from "@/types/domain";

type Reassurance = { icon: LucideIcon; text: string };

// The last stop before the chat: it calms the seller down, so it does not repeat the briefing.
export function SimulationPreflight({ level, journey, notice, permitted, pending, onStart, onReview, backAction }: {
  level: LevelDefinition;
  journey: UserJourney;
  notice?: ReactNode;
  permitted: boolean;
  pending: boolean;
  onStart: () => void;
  onReview: (origin?: HTMLElement) => void;
  backAction?: ReactNode;
}) {
  const boss = journey.phase === "boss";
  return (
    <section aria-label="Antes da conversa" className="flex min-w-0 flex-col">
      <Card variant="lesson" className="h-auto min-h-(--simulation-panel-height)">
        <CardContent>
          <div className="flex flex-1 flex-col items-center justify-center gap-8 px-(--card-spacing) py-8">
            <PreflightMessage level={level} {...preflightMessage({ level, boss, permitted, blocked: Boolean(notice) })} />
            {notice ? <div className="w-full max-w-lg">{notice}</div> : <>
              {permitted && <Reassurances items={boss ? bossReassurances(level) : simulationReassurances(level)} />}
              {!boss && <ChallengeProgress level={level} journey={journey} />}
            </>}
          </div>
        </CardContent>
        <CardFooter className="flex-wrap border-0">
          {backAction}
          <Button variant="ghost" disabled={pending} onClick={(event) => onReview(event.currentTarget)}>Revisar fundamentos</Button>
          <Button className="ml-auto" disabled={pending || !permitted || Boolean(notice)} onClick={onStart}>{boss ? "Iniciar desafio" : "Iniciar simulação"}<ArrowRight data-icon="inline-end" /></Button>
        </CardFooter>
      </Card>
    </section>
  );
}

function PreflightMessage({ level, title, description }: { level: LevelDefinition; title: string; description?: string }) {
  const illustration = SIMULATOR_MODULES.find((candidate) => candidate.levelId === level.id)?.illustration;
  return (
    <div className="flex max-w-lg flex-col items-center gap-2 text-center">
      {illustration && <Image src={illustration} alt="" width={96} height={96} className="mb-2 size-24 object-contain" />}
      <h2 className="font-heading text-2xl font-semibold text-balance">{title}</h2>
      {description && <p className="text-base leading-relaxed text-pretty text-muted-foreground">{description}</p>}
    </div>
  );
}

function preflightMessage({ level, boss, permitted, blocked }: { level: LevelDefinition; boss: boolean; permitted: boolean; blocked: boolean }) {
  if (blocked) return { title: "Falta um passo para liberar este nível" };
  if (!boss) return { title: "Tudo pronto para conversar com o lead", description: "Esta conversa é um treino com um lead virtual. Você não precisa acertar tudo de primeira." };
  const title = level.boss?.title ?? level.title;
  if (!permitted) return { title, description: "O desafio está bloqueado. Vença as simulações que faltam para tentar de novo." };
  return { title, description: "É o mesmo tipo de conversa que você praticou nas simulações, agora com limite de tempo." };
}

function simulationReassurances(level: LevelDefinition): Reassurance[] {
  return [
    { icon: Clock3, text: "Não há limite de tempo. Pense com calma antes de responder ao lead." },
    { icon: RotateCcw, text: simulationRetry(level) },
    ...(level.id === 5 ? [{ icon: PenLine, text: "Você pode enviar o relatório duas vezes. Se o primeiro for recusado, um aviso mostra o que corrigir." }] : []),
    { icon: level.id === 5 ? LightbulbOff : Lightbulb, text: simulationHelp(level) },
  ];
}

function simulationRetry(level: LevelDefinition) {
  if (level.id === 2) return "Você pode enviar o diagnóstico duas vezes. Se o primeiro não passar, um aviso mostra o que corrigir.";
  // A serious mistake only shows a warning; the conversation goes on.
  if (level.id === 3) return "Se você errar, a conversa continua. Um aviso aponta o erro, e você o corrige na mensagem seguinte.";
  if (level.id >= 4) return "Se você errar uma mensagem, um aviso aponta o erro e a conversa continua. Se você errar a decisão de qualificar ou desqualificar o lead, a partida acaba.";
  return "Se você errar, a conversa continua. Corrija na mensagem seguinte.";
}

// The diagnosis panel shows what is still missing and the ideas; the other levels offer an example for each question.
function simulationHelp(level: LevelDefinition) {
  if (level.id === 2) return "Você tem ajuda: o painel mostra o que falta descobrir e sugere perguntas.";
  if (level.id === 3) return "Você tem ajuda: o painel sugere o que dizer até o motivo real aparecer.";
  if (level.id === 4) return "Você tem ajuda: o painel mostra o que falta descobrir sobre o lead e sugere o que dizer.";
  if (level.id === 5) return "Neste nível, o painel não sugere o que dizer nem mostra o que falta descobrir. A aba Dicas mostra os critérios e as condições.";
  return "Você tem ajuda: sua apresentação já vem pronta e cada pergunta tem um exemplo.";
}

function bossReassurances(level: LevelDefinition): Reassurance[] {
  return [
    { icon: Clock3, text: `Você tem ${BOSS_TIME_LIMIT_MINUTES[level.id]} minutos, e o relógio pausa enquanto o lead responde.` },
    ...(level.id === 2 ? [{ icon: PenLine, text: "No desafio, você envia o diagnóstico uma única vez." }, { icon: LightbulbOff, text: "Neste desafio, o jogo não sugere perguntas. Se precisar rever os conceitos, abra Revisar fundamentos." }] : []),
    ...(level.id === 3 ? [{ icon: LightbulbOff, text: "Neste desafio, o painel não sugere o que dizer. Um desconto antes do motivo real ou uma discussão encerra a partida na hora." }] : []),
    ...(level.id === 5 ? [{ icon: PenLine, text: "No desafio, você envia o relatório uma única vez." }] : []),
    ...(level.id >= 4 ? [{ icon: LightbulbOff, text: "Neste desafio, o painel não sugere o que dizer ao lead." }, { icon: TriangleAlert, text: "A partida acaba na hora se você errar a decisão de qualificar ou desqualificar o lead. Depois da proposta, e até o lead aceitar, também acaba se você discutir com ele ou oferecer desconto antes de descobrir o motivo real da objeção." }] : []),
    { icon: RotateCcw, text: "Se você não vencer o desafio, vença duas simulações seguidas e tente de novo." },
  ];
}

function Reassurances({ items }: { items: Reassurance[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map(({ icon: Icon, text }) => (
        <li key={text} className="flex gap-3 text-sm leading-6"><Icon aria-hidden="true" className="h-lh w-4 shrink-0 text-muted-foreground" /><span className="min-w-0">{text}</span></li>
      ))}
    </ul>
  );
}

function ChallengeProgress({ level, journey }: { level: LevelDefinition; journey: UserJourney }) {
  const recovery = recoveryProgress(journey.recoveryWinsNeeded);
  const progress = recovery ?? getUnlockProgress(journey, level.id);
  if (progress) {
    const label = `${progress.wins} de ${progress.required} ${recovery ? "vitórias seguidas para voltar ao desafio" : "vitórias para liberar o desafio"}`;
    return (
      <div className="flex w-full max-w-80 flex-col gap-2 text-center">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Progress tone="primary" value={progress.wins / progress.required * 100} aria-label="Simulações para liberar o desafio" aria-valuetext={label} />
      </div>
    );
  }
  if (!journey.bossFightsUnlocked[level.id]) return null;
  return <p className="text-center text-sm text-muted-foreground">O desafio deste nível já está liberado. Se preferir, abra a etapa Desafio.</p>;
}
