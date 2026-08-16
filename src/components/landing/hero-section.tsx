import Link from "next/link";
import { LeadershipPreview } from "@/components/landing/leadership-preview";
import { Button } from "@/components/ui/button";
import { BRAND_CONTENT } from "@/constants/brand";
import { LANDING_SUPPORTING_COPY } from "@/constants/landing";

export function HeroSection() {
  return (
    <section className="structural-grid border-b px-6 py-16 md:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.84fr_1.16fr]">
        <div className="motion-enter max-w-xl space-y-6">
          <h1 className="text-balance font-heading text-4xl font-semibold tracking-tight md:text-6xl">
            {BRAND_CONTENT.headline}
          </h1>
          <p className="text-pretty text-lg leading-8 text-muted-foreground">
            {LANDING_SUPPORTING_COPY}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/auth">Criar conta grátis</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/#como-funciona">Ver como funciona</Link>
            </Button>
          </div>
        </div>
        <LeadershipPreview />
      </div>
    </section>
  );
}
