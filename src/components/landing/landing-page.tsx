import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  DatabaseZap,
  FileJson2,
  Gamepad2,
  LockKeyhole,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { LEVELS } from "@/helpers/game/levels";
import { Button } from "@/components/ui/button";

export function LandingPage() {
  const levels = Object.values(LEVELS);
  const features: Array<{
    title: string;
    icon: LucideIcon;
    text: string;
  }> = [
    {
      title: "Simulações comportamentais",
      icon: Bot,
      text: "Leads virtuais reagem ao método do SDR, ao nível da trilha e ao contexto comercial da empresa.",
    },
    {
      title: "Contexto protegido por empresa",
      icon: DatabaseZap,
      text: "Cada empresa treina com seu próprio contexto, dados isolados e telemetria separada.",
    },
    {
      title: "Gaps de competência",
      icon: BarChart3,
      text: "Veja onde o time perde paciência, deixa o CRM incompleto ou trava em boss fights.",
    },
    {
      title: "Retomada com orientação",
      icon: CheckCircle2,
      text: "Quem perde um boss volta ao treino, reforça o método e só avança quando mostra consistência.",
    },
  ];
  const crmFields = [
    ["Dor", "Rampagem lenta"],
    ["Autoridade", "VP de Vendas"],
    ["Budget", "Validar com Finanças"],
    ["Próximo passo", "Agenda com closer"],
  ];
  return (
    <main className="bg-background text-foreground">
      <section className="min-h-[92svh] border-b bg-[linear-gradient(180deg,rgba(9,9,11,1),rgba(24,24,27,0.96))] px-6 py-6 md:py-8">
        <div className="mx-auto flex h-full max-w-7xl flex-col">
          <nav className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold">
              <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
                SG
              </span>
              Serious Game SDR
            </div>
            <div className="flex items-center gap-2">
              <Button asChild size="sm" variant="ghost">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/auth">
                  Criar conta grátis
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          </nav>

          <div className="grid flex-1 items-center gap-6 py-6 md:gap-10 md:py-14 lg:grid-cols-[0.82fr_1.18fr]">
            <div className="max-w-2xl space-y-6 md:space-y-8">
              <div className="inline-flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 text-primary" />
                Arena de performance SDR para times B2B
              </div>
              <div className="space-y-5">
                <h1 className="text-4xl font-semibold leading-[1.03] tracking-normal md:text-6xl">
                  Transforme seu método de vendas em performance comercial.
                </h1>
                <p className="max-w-xl text-lg leading-8 text-muted-foreground">
                  Treine SDRs em simulações avaliadas, identifique gaps de
                  competência e acompanhe a evolução do time antes das conversas
                  reais.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/auth">
                    Criar conta grátis
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/sdr">
                    Ver simulador
                    <Gamepad2 className="size-4" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="rounded-lg border bg-card p-3 shadow-sm md:p-4">
              <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
                <div className="rounded-md border bg-background p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Nível 4</p>
                      <h2 className="font-semibold">O Labirinto</h2>
                    </div>
                    <div className="rounded-md bg-accent px-3 py-1 text-sm text-accent-foreground">
                      Paciência 72%
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="max-w-[75%] rounded-md bg-muted p-3 text-sm">
                      Antes de envolver o diretor, preciso entender se vocês lidam
                      com decisão compartilhada.
                    </div>
                    <div className="ml-auto max-w-[82%] rounded-md bg-primary p-3 text-sm text-primary-foreground">
                      Quem além de você validaria impacto, budget e timing para
                      priorizar esse projeto?
                    </div>
                    <div className="max-w-[80%] rounded-md bg-muted p-3 text-sm">
                      Finanças valida budget, mas o VP de Vendas decide se vira
                      prioridade ainda neste trimestre.
                    </div>
                  </div>
                </div>
                <div className="rounded-md border bg-background p-4">
                  <p className="mb-3 text-sm font-medium">CRM simulado</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:block">
                    {crmFields.map(([label, value]) => (
                      <div
                        className="rounded-md border bg-card p-3 lg:rounded-none lg:border-x-0 lg:border-b-0 lg:bg-transparent lg:px-0"
                        key={label}
                      >
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="text-sm font-medium">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="px-6 py-14">
        <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-4">
          {features.map((feature) => {
            const Icon = feature.icon;

            return (
              <article className="rounded-lg border bg-card p-5" key={feature.title}>
                <Icon className="mb-4 size-5 text-primary" />
                <h2 className="font-semibold">{feature.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {feature.text}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="border-t px-6 py-14">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="space-y-3">
            <p className="text-sm font-medium text-primary">Método de vendas</p>
            <h2 className="text-3xl font-semibold tracking-normal">
              O gestor descreve a venda; o sistema transforma em treino
            </h2>
            <p className="max-w-xl leading-7 text-muted-foreground">
              A configuração inicial transforma linguagem natural em JSON validado
              para ICP, dores, objeções, ticket médio e critérios de decisão.
              Esse contexto guia leads, fases, CRM e avaliação dos SDRs.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {[
              ["ICP", "Quem deve avançar, quem deve ser desqualificado e por quê."],
              ["Dores", "O que o SDR precisa investigar antes de apresentar solução."],
              ["Objeções", "Como acolher, isolar e contornar resistência sem atrito."],
            ].map(([title, text]) => (
              <article className="rounded-lg border bg-card p-5" key={title}>
                <FileJson2 className="mb-4 size-5 text-primary" />
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y bg-muted/40 px-6 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-primary">Trilha de performance</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-normal">
                SDRs evoluem por domínio, não por tentativa solta
              </h2>
            </div>
            <Button asChild variant="outline">
              <Link href="/sdr">Ver experiencia SDR</Link>
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {levels.map((level) => (
              <article className="rounded-lg border bg-background p-5" key={level.id}>
                <p className="text-xs uppercase text-muted-foreground">Nível {level.id}</p>
                <h3 className="mt-2 font-semibold">{level.title.replace(/^Nível \d: /, "")}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {level.focus}
                </p>
                {level.boss ? (
                  <p className="mt-4 rounded-md bg-secondary p-3 text-sm">
                    Boss: {level.boss.title}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 max-w-2xl">
            <p className="text-sm font-medium text-primary">Acesso gratuito</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-normal">
              Treine e valide o método sem cobrança
            </h2>
            <p className="mt-3 leading-7 text-muted-foreground">
              Nesta fase do projeto, gestores e SDRs têm acesso gratuito à
              trilha, às simulações, ao CRM e aos analytics.
            </p>
          </div>
          <div className="rounded-lg border bg-muted/40 p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="font-semibold">Acesso livre nesta fase</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Basta criar a conta da empresa para começar o treinamento.
                </p>
              </div>
              <Button asChild>
                <Link href="/auth">
                  Criar conta grátis
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y bg-muted/40 px-6 py-14">
        <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-3">
          <article className="rounded-lg border bg-background p-5">
            <BarChart3 className="mb-4 size-5 text-primary" />
            <h2 className="font-semibold">Analytics reais de aprendizagem</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Acompanhe progresso por nível, boss fights, gaps de competência,
              retenção de paciência e custo médio por simulação.
            </p>
          </article>
          <article className="rounded-lg border bg-background p-5">
            <MessageSquareText className="mb-4 size-5 text-primary" />
            <h2 className="font-semibold">Telemetria xAPI-SG</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Cada interação relevante vira sentença Actor-Verb-Object para
              sustentar dashboards, export acadêmico e validação do TCC.
            </p>
          </article>
          <article className="rounded-lg border bg-background p-5">
            <LockKeyhole className="mb-4 size-5 text-primary" />
            <h2 className="font-semibold">Isolamento multi-tenant</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Autenticação, RLS forçado e chaves `tenant_id` preservam dados,
              contexto comercial e telemetria de cada empresa.
            </p>
          </article>
        </div>
      </section>

      <section className="px-6 py-14">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 rounded-lg border bg-card p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm text-muted-foreground">
              <Sparkles className="size-4 text-primary" />
              Do treinamento ao dashboard
            </div>
            <h2 className="text-2xl font-semibold tracking-normal">
              Comece a transformar método em execução consistente
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Configure o contexto comercial, rode simulações avaliadas e
              acompanhe os sinais que mostram se o time está pronto para
              conversas reais.
            </p>
          </div>
          <Button asChild size="lg">
            <Link href="/auth">
              Criar conta grátis
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
