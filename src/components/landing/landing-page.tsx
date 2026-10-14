import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight, ArrowUpRight, BarChart3, Bot, CheckCircle2, DatabaseZap,
  Gamepad2, type LucideIcon,
} from "lucide-react";
import { BRAND_CONTENT } from "@/constants/brand";
import { LEVELS } from "@/helpers/game/levels";
import { BrandMark } from "@/components/brand/brand-mark";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const features: Array<{ title: string; icon: LucideIcon; text: string }> = [
  { title: "Conversas que desafiam", icon: Bot, text: "Pratique abordagens e receba feedback a cada\u00a0resposta." },
  { title: "Seu método de vendas", icon: DatabaseZap, text: "Treine com as dores, objeções e critérios da sua\u00a0empresa." },
  { title: "Evolução visível", icon: BarChart3, text: "Descubra os pontos fortes e as lacunas do seu\u00a0time." },
  { title: "Prática com direção", icon: CheckCircle2, text: "Reforce o método e avance com\u00a0consistência." },
];

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4" />{children}</p>;
}

function LandingHero() {
  return (
    <section className="page-container grid items-center gap-6 py-10 lg:grid-cols-2 lg:gap-12 lg:py-16">
      <div className="motion-enter flex flex-col items-start gap-6">
        <Eyebrow>Aprenda na prática</Eyebrow>
        <h1 className="hero-title">{BRAND_CONTENT.headlineOpening}{" "}<span className="block text-muted-foreground">{BRAND_CONTENT.headlineEmphasis}</span></h1>
        <p className="max-w-md text-base leading-7 text-muted-foreground md:text-lg">{BRAND_CONTENT.supportingCopy}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg"><Link href="/auth">Criar conta grátis <ArrowUpRight data-icon="inline-end" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/sdr">Ver simulador <Gamepad2 data-icon="inline-end" /></Link></Button>
        </div>
      </div>
      <TrainingIllustration className="motion-panel mx-auto w-full max-w-xl" kind="practice" preload />
    </section>
  );
}

function FeaturesSection() {
  return (
    <section className="page-container grid gap-8 border-y py-8 sm:grid-cols-2 lg:grid-cols-4 lg:py-10">
      {features.map(({ icon: Icon, text, title }) => (
        <article className="flex flex-col items-start gap-3" key={title}>
          <Icon aria-hidden="true" className="size-5" />
          <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-sm leading-6 text-muted-foreground">{text}</p>
        </article>
      ))}
    </section>
  );
}

function SalesMethodSection() {
  return (
    <section className="page-container grid items-center gap-8 py-16 lg:grid-cols-2 lg:gap-16 lg:py-20" id="metodo">
      <div className="flex flex-col gap-5">
        <Eyebrow>Da conversa ao CRM</Eyebrow>
        <h2 className="section-title">Seu método.<br />Um treino com&nbsp;contexto.</h2>
        <p className="max-w-md leading-7 text-muted-foreground">Defina o cliente ideal, as dores e as objeções. O SDR pratica a conversa e registra o próximo&nbsp;passo.</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">Cliente ideal</Badge>
          <Badge variant="secondary">Dores e objeções</Badge>
          <Badge variant="secondary">Critérios de decisão</Badge>
        </div>
        <Button asChild className="mt-2 self-start" variant="outline"><Link href="/dashboard/configuracao">Configurar meu método <ArrowUpRight data-icon="inline-end" /></Link></Button>
      </div>
      <TrainingIllustration className="mx-auto w-full max-w-lg" kind="crm" />
    </section>
  );
}

function LearningTrail() {
  return (
    <section className="page-container pb-16 lg:pb-20" id="trilha">
      <div className="mb-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-xl flex-col gap-4"><Eyebrow>Uma etapa por vez</Eyebrow><h2 className="section-title">Pratique. Aprenda.<br />Avance com&nbsp;consistência.</h2></div>
        <Button asChild variant="outline"><Link href="/sdr">Ver experiência SDR <ArrowUpRight data-icon="inline-end" /></Link></Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.values(LEVELS).map((level) => (
          <Card key={level.id} size="sm">
            <CardHeader>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Nível {level.id}</p>
              <CardTitle><h3>{level.title.replace(/^Nível \d: /, "")}</h3></CardTitle>
            </CardHeader>
            {level.boss ? <CardContent className="mt-auto"><CardDescription>Desafio: {level.boss.title}</CardDescription></CardContent> : null}
          </Card>
        ))}
      </div>
    </section>
  );
}

function EvidenceSection() {
  return (
    <section className="page-container pb-16 lg:pb-20" id="evidencias">
      <Card className="py-0" tone="inverse">
        <CardContent className="grid items-center gap-8 p-6 md:p-10 lg:grid-cols-2 lg:gap-12">
          <div className="flex flex-col gap-5">
            <Eyebrow>Evidência para decidir</Eyebrow>
            <h2 className="section-title">Veja o progresso.<br />Oriente o próximo&nbsp;passo.</h2>
            <p className="max-w-md leading-7 text-muted-foreground">Níveis concluídos, lacunas de competência e evolução da paciência. Dados para orientar o&nbsp;time.</p>
            <Button asChild className="self-start"><Link href="/dashboard">Conhecer o dashboard <ArrowUpRight data-icon="inline-end" /></Link></Button>
          </div>
          <div className="rounded-lg bg-background p-4 md:p-6">
            <TrainingIllustration className="mx-auto w-full max-w-md" kind="progress" />
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function AccessSection() {
  return (
    <section className="page-container pb-12">
      <div className="flex flex-col items-start justify-between gap-6 rounded-xl bg-primary p-6 text-primary-foreground md:flex-row md:items-center md:p-10">
        <div className="flex flex-col gap-3"><p className="section-eyebrow">Acesso gratuito</p><h2 className="section-title">O próximo passo<br />é&nbsp;praticar.</h2></div>
        <Button asChild size="lg" variant="inverse"><Link href="/auth">Criar conta grátis <ArrowRight data-icon="inline-end" /></Link></Button>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <main>
      <LandingHero />
      <FeaturesSection />
      <SalesMethodSection />
      <LearningTrail />
      <EvidenceSection />
      <AccessSection />
      <footer className="page-container flex flex-wrap items-center justify-between gap-4 border-t py-8 text-sm text-muted-foreground"><BrandMark /><p>Treinar. Acompanhar. Avaliar. Decidir.</p></footer>
    </main>
  );
}
