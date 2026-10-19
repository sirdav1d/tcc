import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LandingPhoto } from "@/components/landing/landing-photo";
import { Button } from "@/components/ui/button";
import { preventOrphan } from "@/helpers/prevent-orphan";
import { LANDING_SIGNUP_HREF } from "@/constants/landing";

export function HeroSection() {
  return (
    <section className="page-container landing-hero" aria-labelledby="home-title">
      <div className="landing-hero-photo"><LandingPhoto scene="hero" preload /></div>
      <div className="landing-hero-copy">
        <h1 id="home-title" className="hero-title">
          <span>O cliente sai do roteiro.</span>
          <span className="text-muted-foreground">{preventOrphan("Seu time comercial também deveria sair.")}</span>
        </h1>
        <p>{preventOrphan("Simulações de vendas com IA para praticar perguntas,\nenfrentar objeções e conduzir a conversa\naté o próximo passo.")}</p>
        <div className="landing-hero-actions">
          <Button asChild size="lg"><Link href={LANDING_SIGNUP_HREF}>Criar conta grátis <ArrowUpRight data-icon="inline-end" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/sdr">Ver simulador</Link></Button>
        </div>
      </div>
    </section>
  );
}
