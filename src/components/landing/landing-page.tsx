import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight, ArrowUpRight,
} from "lucide-react";
import { HeroSection } from "@/components/landing/hero-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { WaitlistSection } from "@/components/landing/waitlist-section";
import { LevelJourney } from "@/components/landing/level-journey";
import { ProcessSection } from "@/components/landing/process-section";
import { SimulationSection } from "@/components/landing/simulation-section";
import { COMPANY_CONTEXT_EDIT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4" />{children}</p>;
}

function SalesMethodSection() {
  return (
    <section className="page-container grid items-center gap-8 py-16 lg:grid-cols-2 lg:gap-16 lg:py-20" id="metodo">
      <div className="flex flex-col gap-5">
        <Eyebrow>Da conversa ao CRM</Eyebrow>
        <h2 className="section-title">BANT na prática.<br />Um treino com&nbsp;contexto.</h2>
        <p className="max-w-md leading-7 text-muted-foreground">Defina o cliente ideal, as dores e as objeções. O SDR pratica a conversa e registra o próximo&nbsp;passo.</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">Cliente ideal</Badge>
          <Badge variant="secondary">Dores e objeções</Badge>
          <Badge variant="secondary">Critérios de decisão</Badge>
        </div>
        <Button asChild className="mt-2 self-start" variant="outline"><Link href={COMPANY_CONTEXT_PATH}>{COMPANY_CONTEXT_EDIT_LABEL} <ArrowUpRight data-icon="inline-end" /></Link></Button>
      </div>
      <TrainingIllustration className="mx-auto w-full max-w-lg" kind="crm" />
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
    <>
    <main>
      <HeroSection />
      <ProcessSection />
      <SalesMethodSection />
      <SimulationSection />
      <LevelJourney />
      <EvidenceSection />
      <WaitlistSection />
      <AccessSection />
    </main>
    <LandingFooter />
    </>
  );
}
