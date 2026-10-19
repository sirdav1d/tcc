import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LandingHeading } from "@/components/landing/landing-heading";
import { Button } from "@/components/ui/button";
import { LANDING_SIGNUP_HREF } from "@/constants/landing";

export function FinalCtaSection() {
  return (
    <section className="page-container landing-final-cta" aria-labelledby="final-cta-title">
      <div className="surface-inverted landing-final-card">
        <LandingHeading title="Prepare seu time" complement="para a próxima conversa." id="final-cta-title" />
        <Button asChild size="lg"><Link href={LANDING_SIGNUP_HREF}>Criar conta grátis <ArrowUpRight data-icon="inline-end" /></Link></Button>
      </div>
    </section>
  );
}
