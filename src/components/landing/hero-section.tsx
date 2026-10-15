import Link from "next/link";
import { ArrowUpRight, Gamepad2 } from "lucide-react";
import { TrainingIllustration } from "@/components/brand/training-illustration";
import { Button } from "@/components/ui/button";
import { BRAND_CONTENT } from "@/constants/brand";

export function HeroSection() {
  return (
    <section className="page-container grid items-center gap-6 py-10 lg:grid-cols-2 lg:gap-12 lg:py-16">
      <div className="motion-enter flex flex-col items-start gap-6">
        <p className="section-eyebrow"><ArrowUpRight aria-hidden="true" className="size-4" />Aprenda na prática</p>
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
