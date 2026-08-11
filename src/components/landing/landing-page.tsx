import Image from "next/image";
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
import { BRAND_CONTENT } from "@/constants/brand";
import { LEVELS } from "@/helpers/game/levels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const features: Array<{ title: string; icon: LucideIcon; text: string }> = [
  { title: "Simulações comportamentais", icon: Bot, text: "Leads virtuais reagem ao método do SDR, ao nível da trilha e ao contexto comercial da empresa." },
  { title: "Contexto protegido por empresa", icon: DatabaseZap, text: "Cada empresa treina com seu próprio contexto, dados isolados e telemetria separada." },
  { title: "Gaps de competência", icon: BarChart3, text: "Veja onde o time perde paciência, deixa o CRM incompleto ou trava em boss fights." },
  { title: "Retomada com orientação", icon: CheckCircle2, text: "Quem perde um boss volta ao treino, reforça o método e só avança quando mostra consistência." },
];

const crmFields = [
  ["Dor", "Rampagem lenta"],
  ["Autoridade", "VP de Vendas"],
  ["Budget", "Validar com Finanças"],
  ["Próximo passo", "Agenda com closer"],
];

export function LandingPage() {
  const levels = Object.values(LEVELS);

  return (
    <main className="bg-background text-foreground">
      <section className="structural-grid border-b px-6 py-14 md:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="motion-enter max-w-2xl space-y-7">
            <Badge variant="outline"><ShieldCheck className="size-3.5" /> Arena de performance SDR para times B2B</Badge>
            <div className="space-y-5">
              <p className="text-xs font-semibold tracking-[0.14em] text-brass uppercase">Serious Game SDR</p>
              <h1 className="text-balance font-heading text-4xl font-semibold tracking-tight md:text-6xl">{BRAND_CONTENT.headline}</h1>
              <p className="max-w-xl text-pretty text-lg leading-8 text-muted-foreground">{BRAND_CONTENT.supportingCopy}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/auth">Criar conta grátis <ArrowRight className="size-4" /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="/sdr">Ver simulador <Gamepad2 className="size-4" /></Link></Button>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
              {BRAND_CONTENT.sequence.map((item, index) => <div className="border-l border-brass pl-3 text-sm font-medium" key={item}><span className="block text-xs text-muted-foreground">0{index + 1}</span>{item}</div>)}
            </div>
          </div>

          <Card className="motion-panel overflow-hidden bg-card/95 shadow-surface">
            <CardContent className="grid gap-4 p-3 md:grid-cols-[1fr_210px] md:p-4">
              <div className="rounded-md border border-border/80 bg-background p-4">
                <div className="mb-5 flex items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Nível 4</p><h2 className="font-heading font-semibold">O Labirinto</h2></div><Badge className="bg-warning-soft text-warning">Paciência 72%</Badge></div>
                <div className="space-y-3 text-sm"><div className="max-w-[78%] rounded-md bg-muted p-3">Antes de envolver o diretor, preciso entender se vocês lidam com decisão compartilhada.</div><div className="ml-auto max-w-[84%] rounded-md bg-primary p-3 text-primary-foreground">Quem além de você validaria impacto, budget e timing para priorizar esse projeto?</div><div className="max-w-[80%] rounded-md bg-muted p-3">Finanças valida budget, mas o VP de Vendas decide se vira prioridade ainda neste trimestre.</div></div>
              </div>
              <div className="rounded-md border border-border/80 bg-card p-4"><p className="mb-3 text-sm font-medium">CRM simulado</p><div className="grid gap-2">{crmFields.map(([label, value]) => <div className="border-b border-border/70 pb-2 last:border-0" key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="text-sm font-medium">{value}</p></div>)}</div></div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="px-6 py-16"><div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-4">{features.map(({ icon: Icon, text, title }) => <Card key={title}><CardHeader><Icon className="size-5 text-brass" /><CardTitle>{title}</CardTitle><CardDescription>{text}</CardDescription></CardHeader></Card>)}</div></section>

      <section className="border-y bg-secondary/40 px-6 py-16"><div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.9fr_1.1fr]"><div className="space-y-4"><p className="text-xs font-semibold tracking-[0.14em] text-brass uppercase">Método de vendas</p><h2 className="text-balance font-heading text-3xl font-semibold tracking-tight">O gestor descreve a venda; o sistema transforma em treino</h2><p className="leading-7 text-muted-foreground">A configuração inicial transforma linguagem natural em JSON validado para ICP, dores, objeções, ticket médio e critérios de decisão. Esse contexto guia leads, fases, CRM e avaliação dos SDRs.</p></div><div className="grid gap-3 sm:grid-cols-3">{[["ICP", "Quem deve avançar, quem deve ser desqualificado e por quê."], ["Dores", "O que o SDR precisa investigar antes de apresentar solução."], ["Objeções", "Como acolher, isolar e contornar resistência sem atrito."]].map(([title, text]) => <Card key={title}><CardHeader><FileJson2 className="size-5 text-brass" /><CardTitle>{title}</CardTitle><CardDescription>{text}</CardDescription></CardHeader></Card>)}</div></div></section>

      <section className="px-6 py-16"><div className="mx-auto max-w-7xl"><div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold tracking-[0.14em] text-brass uppercase">Trilha de performance</p><h2 className="mt-2 text-balance font-heading text-3xl font-semibold tracking-tight">SDRs evoluem por domínio, não por tentativa solta</h2></div><Button asChild variant="outline"><Link href="/sdr">Ver experiência SDR</Link></Button></div><div className="grid gap-3 md:grid-cols-3">{levels.map((level) => <Card key={level.id}><CardHeader><p className="text-xs font-semibold text-muted-foreground uppercase">Nível {level.id}</p><CardTitle>{level.title.replace(/^Nível \d: /, "")}</CardTitle><CardDescription>{level.focus}</CardDescription></CardHeader>{level.boss ? <CardContent><Badge variant="secondary">Boss: {level.boss.title}</Badge></CardContent> : null}</Card>)}</div></div></section>

      <section className="border-y bg-secondary/40 px-6 py-16"><div className="mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-2"><Image alt="Profissional se preparando para uma conversa comercial" className="rounded-lg border border-border/80 object-cover shadow-surface" height={1024} src="/brand/commercial-preparation.webp" width={1536} /><div className="space-y-5"><p className="text-xs font-semibold tracking-[0.14em] text-brass uppercase">Acesso gratuito</p><h2 className="text-balance font-heading text-3xl font-semibold tracking-tight">Treine e valide o método sem cobrança</h2><p className="leading-7 text-muted-foreground">Nesta fase do projeto, gestores e SDRs têm acesso gratuito à trilha, às simulações, ao CRM e aos analytics.</p><Button asChild><Link href="/auth">Criar conta grátis <ArrowRight className="size-4" /></Link></Button></div></div></section>

      <section className="px-6 py-16"><div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[1.1fr_0.9fr]"><div className="grid gap-4 sm:grid-cols-2"><Image alt="Progresso de treinamento visível" className="rounded-lg border border-border/80 object-cover shadow-surface" height={1024} src="/brand/visible-progress.webp" width={1536} /><Image alt="Vendedor em contexto comercial" className="rounded-lg border border-border/80 object-cover shadow-surface" height={1024} src="/brand/seller-portrait-man.webp" width={1536} /><Image alt="Vendedora em contexto comercial" className="rounded-lg border border-border/80 object-cover shadow-surface sm:col-span-2" height={1024} src="/brand/seller-portrait-woman.webp" width={1536} /></div><div className="space-y-4"><p className="text-xs font-semibold tracking-[0.14em] text-brass uppercase">Evidência para decidir</p><h2 className="text-balance font-heading text-3xl font-semibold tracking-tight">Analytics reais de aprendizagem</h2><p className="leading-7 text-muted-foreground">Acompanhe progresso por nível, boss fights, gaps de competência, retenção de paciência e custo médio por simulação.</p><Separator />{[[MessageSquareText, "Telemetria xAPI-SG", "Cada interação relevante sustenta dashboards, export acadêmico e validação do TCC."], [LockKeyhole, "Isolamento multi-tenant", "Autenticação, RLS forçado e tenant_id preservam contexto e telemetria de cada empresa."]].map(([Icon, title, text]) => { const IconComponent = Icon as LucideIcon; return <div className="flex gap-3" key={title as string}><IconComponent className="mt-1 size-5 shrink-0 text-brass" /><div><h3 className="font-medium">{title as string}</h3><p className="text-sm leading-6 text-muted-foreground">{text as string}</p></div></div> })}</div></div></section>

      <section className="px-6 pb-16"><Card className="mx-auto max-w-7xl bg-primary text-primary-foreground"><CardContent className="flex flex-col gap-5 p-7 md:flex-row md:items-center md:justify-between"><div><div className="mb-3 inline-flex items-center gap-2 text-sm text-primary-foreground/80"><Sparkles className="size-4" /> Do treinamento ao dashboard</div><h2 className="text-balance font-heading text-2xl font-semibold">Comece a transformar método em execução consistente</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-primary-foreground/80">Configure o contexto comercial, rode simulações avaliadas e acompanhe os sinais que mostram se o time está pronto para conversas reais.</p></div><Button asChild className="bg-background text-foreground hover:bg-background/90" size="lg"><Link href="/auth">Criar conta grátis <ArrowRight className="size-4" /></Link></Button></CardContent></Card></section>
    </main>
  );
}
