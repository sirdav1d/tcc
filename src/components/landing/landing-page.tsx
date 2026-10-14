import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight, ArrowUpRight, BarChart3, Bot, CheckCircle2, DatabaseZap,
  FileJson2, Gamepad2, LockKeyhole, MessageSquareText, ShieldCheck, type LucideIcon,
} from "lucide-react";
import { BRAND_CONTENT } from "@/constants/brand";
import { LEVELS } from "@/helpers/game/levels";
import { BrandMark } from "@/components/brand/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const features: Array<{ title: string; icon: LucideIcon; text: string }> = [
  { title: "Simulações comportamentais", icon: Bot, text: "Leads virtuais reagem ao método do SDR, ao nível da trilha e ao contexto comercial da empresa." },
  { title: "Contexto da sua empresa", icon: DatabaseZap, text: "Cada empresa treina com seu próprio contexto, dados isolados e telemetria separada." },
  { title: "Gaps de competência", icon: BarChart3, text: "Veja onde o time perde paciência, deixa o CRM incompleto ou trava em boss fights." },
  { title: "Retomada com orientação", icon: CheckCircle2, text: "Quem perde um boss volta ao treino, reforça o método e avança quando mostra consistência." },
];

const crmFields = [
  ["Dor", "Rampagem lenta"], ["Autoridade", "VP de Vendas"],
  ["Budget", "Validar com Finanças"], ["Próximo passo", "Agenda com closer"],
];

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4 text-brass" />{children}</p>;
}

function LandingHero() {
  return (
    <section className="page-container pb-10 pt-14 text-center md:pb-16 md:pt-20">
      <div className="motion-enter mx-auto flex max-w-4xl flex-col items-center gap-7">
        <Eyebrow>Vendas se aprendem na prática</Eyebrow>
        <h1 className="hero-title max-w-[19ch]">{BRAND_CONTENT.headlineOpening}{" "}<span className="block text-muted-foreground">{BRAND_CONTENT.headlineEmphasis}</span></h1>
        <p className="max-w-2xl text-pretty text-base leading-7 text-muted-foreground md:text-lg md:leading-8">{BRAND_CONTENT.supportingCopy}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg"><Link href="/auth">Criar conta grátis <ArrowUpRight data-icon="inline-end" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/sdr">Ver simulador <Gamepad2 data-icon="inline-end" /></Link></Button>
        </div>
      </div>
    </section>
  );
}

function SimulatorPreview() {
  return (
    <Card className="motion-panel py-0" aria-label="Demonstração do simulador e CRM">
      <CardHeader className="border-b py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant="secondary">Exemplo de simulação</Badge>
          <span className="text-xs text-muted-foreground">Nível 4 · Decisão compartilhada</span>
        </div>
      </CardHeader>
      <CardContent className="grid flex-1 gap-6 pb-6 sm:grid-cols-[1fr_160px] xl:grid-cols-[1fr_180px]">
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-heading text-xl font-semibold">O Labirinto</h3>
            <Badge variant="outline">Paciência 72%</Badge>
          </div>
          <ol aria-label="Conversa de exemplo" className="flex flex-col gap-3 text-sm leading-6">
            <li className="mr-5 rounded-md bg-muted p-4">Antes de envolver o diretor, preciso entender se vocês lidam com decisão compartilhada.</li>
            <li className="ml-5 rounded-md bg-primary p-4 text-primary-foreground">Quem além de você validaria impacto, budget e timing para priorizar esse projeto?</li>
            <li className="mr-5 rounded-md bg-muted p-4">Finanças valida budget, mas o VP de Vendas decide se vira prioridade ainda neste trimestre.</li>
          </ol>
        </div>
        <aside className="min-w-0 rounded-md bg-muted p-4">
          <h3 className="mb-4 font-medium">CRM simulado</h3>
          <dl className="flex flex-col gap-4">
            {crmFields.map(([label, value]) => (
              <div className="border-b pb-3 last:border-0 last:pb-0" key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </CardContent>
    </Card>
  );
}

function PracticeSection() {
  return (
    <section className="page-container grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
      <Card className="py-0" tone="inverse">
        <CardContent className="flex h-full flex-col justify-between gap-12 p-7 md:p-10">
          <div className="flex flex-col gap-6">
            <Eyebrow>Do método à conversa</Eyebrow>
            <h2 className="section-title max-w-[12ch]">Prática primeiro.<br /><span className="text-muted-foreground">Evolução sempre.</span></h2>
            <p className="max-w-sm text-base leading-7 text-muted-foreground">Um ambiente seguro para testar abordagens, aprender com cada resposta e chegar mais preparado à próxima venda.</p>
          </div>
          <div className="grid grid-cols-2 gap-5 border-t pt-6 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {BRAND_CONTENT.sequence.map((item, index) => (
              <div key={item}><span className="mb-2 block font-mono text-xs text-brass">0{index + 1}</span><p className="text-sm font-medium">{item}</p></div>
            ))}
          </div>
        </CardContent>
      </Card>
      <SimulatorPreview />
    </section>
  );
}

function FeaturesSection() {
  return (
    <section className="page-container grid gap-8 py-16 md:grid-cols-2 md:py-24 xl:grid-cols-4">
      {features.map(({ icon: Icon, text, title }) => (
        <article className="flex flex-col items-start gap-4" key={title}>
          <Icon aria-hidden="true" className="size-6 text-brass" />
          <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-sm leading-7 text-muted-foreground">{text}</p>
        </article>
      ))}
    </section>
  );
}

function SalesMethodSection() {
  return (
    <section className="page-container scroll-mt-28 border-t py-16 md:py-24" id="metodo">
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-20">
        <div className="flex flex-col gap-5">
          <Eyebrow>Método de vendas</Eyebrow>
          <h2 className="section-title">O gestor descreve a venda; o sistema transforma em treino</h2>
          <p className="leading-7 text-muted-foreground">A configuração inicial transforma linguagem natural em JSON validado para ICP, dores, objeções, ticket médio e critérios de decisão. Esse contexto guia leads, fases, CRM e avaliação dos SDRs.</p>
          <Button asChild className="self-start" variant="outline"><Link href="/dashboard/configuracao">Configurar meu método <ArrowUpRight data-icon="inline-end" /></Link></Button>
        </div>
        <div className="flex flex-col gap-4">
          {[
            ["ICP", "Quem deve avançar, quem deve ser desqualificado e por quê."],
            ["Dores", "O que o SDR precisa investigar antes de apresentar solução."],
            ["Objeções", "Como acolher, isolar e contornar resistência sem atrito."],
          ].map(([title, text]) => (
            <Card key={title}>
              <CardHeader>
                <div className="mb-2 flex items-center justify-between"><CardTitle><h3>{title}</h3></CardTitle><FileJson2 aria-hidden="true" className="size-5 text-brass" /></div>
                <CardDescription>{text}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function LearningTrail() {
  return (
    <section className="page-container scroll-mt-28 pb-16 md:pb-24" id="trilha">
      <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-2xl flex-col gap-5"><Eyebrow>Trilha de performance</Eyebrow><h2 className="section-title">SDRs evoluem por domínio, não por tentativa solta</h2></div>
        <Button asChild variant="outline"><Link href="/sdr">Ver experiência SDR <ArrowUpRight data-icon="inline-end" /></Link></Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.values(LEVELS).map((level) => (
          <Card key={level.id}>
            <CardHeader>
              <p className="mb-4 font-mono text-sm text-brass">0{level.id} — Nível {level.id}</p>
              <CardTitle><h3>{level.title.replace(/^Nível \d: /, "")}</h3></CardTitle>
              <CardDescription>{level.focus}</CardDescription>
            </CardHeader>
            {level.boss ? <CardContent className="mt-auto"><Badge variant="secondary">Boss: {level.boss.title}</Badge></CardContent> : null}
          </Card>
        ))}
      </div>
    </section>
  );
}

function EvidenceSection() {
  return (
    <section className="page-container scroll-mt-28 pb-16 md:pb-24" id="evidencias">
      <Card className="py-0" tone="inverse">
        <CardContent className="grid gap-10 p-7 md:p-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20 lg:p-12">
          <div className="flex flex-col gap-6">
            <Eyebrow>Evidência para decidir</Eyebrow>
            <h2 className="section-title">Analytics reais de aprendizagem</h2>
            <p className="text-base leading-7 text-muted-foreground">Acompanhe progresso por nível, boss fights, gaps de competência, retenção de paciência e custo médio por simulação.</p>
            <Button asChild className="self-start"><Link href="/dashboard">Conhecer o dashboard <ArrowUpRight data-icon="inline-end" /></Link></Button>
          </div>
          <div className="flex flex-col justify-center gap-8">
            {[
              { icon: MessageSquareText, title: "Telemetria xAPI-SG", text: "Cada interação relevante sustenta dashboards, export acadêmico e validação do TCC." },
              { icon: LockKeyhole, title: "Isolamento multi-tenant", text: "Autenticação e dados separados preservam o contexto e a telemetria de cada empresa." },
              { icon: ShieldCheck, title: "Critérios consistentes", text: "Progressão, paciência e conclusão seguem as mesmas regras em todas as simulações." },
            ].map(({ icon: Icon, title, text }) => (
              <div className="flex gap-4" key={title}><Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-brass" /><div><h3 className="mb-2 font-medium">{title}</h3><p className="text-sm leading-7 text-muted-foreground">{text}</p></div></div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function AccessSection() {
  return (
    <section className="page-container pb-16">
      <div className="rounded-[32px] bg-primary p-7 text-primary-foreground md:p-12">
        <div className="grid items-end gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div className="flex flex-col gap-5"><p className="section-eyebrow"><CheckCircle2 aria-hidden="true" className="size-4" />Acesso gratuito</p><h2 className="section-title">Do treinamento ao dashboard.<br />Tudo começa com prática.</h2></div>
          <div className="flex flex-col items-start gap-6"><p className="max-w-md leading-7">Nesta fase do projeto, gestores e SDRs têm acesso gratuito à trilha, às simulações, ao CRM e aos analytics.</p><Button asChild size="lg" variant="inverse"><Link href="/auth">Criar conta grátis <ArrowRight data-icon="inline-end" /></Link></Button></div>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <main>
      <LandingHero />
      <PracticeSection />
      <FeaturesSection />
      <SalesMethodSection />
      <LearningTrail />
      <EvidenceSection />
      <AccessSection />
      <footer className="page-container flex flex-wrap items-center justify-between gap-4 border-t py-8 text-sm text-muted-foreground"><BrandMark /><p>Treinar. Acompanhar. Avaliar. Decidir.</p></footer>
    </main>
  );
}
