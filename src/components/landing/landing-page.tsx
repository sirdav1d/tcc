import { HeroSection } from "@/components/landing/hero-section";
import { PainSection } from "@/components/landing/pain-section";
import { SolutionsSection } from "@/components/landing/solutions-section";
import { MethodSections } from "@/components/landing/method-sections";
import { FaqSection } from "@/components/landing/faq-section";
import { FinalCtaSection } from "@/components/landing/final-cta-section";
import { LandingFooter } from "@/components/landing/landing-footer";

export function LandingPage() {
  return (
    <div className="landing-home" id="topo">
      <main>
        <HeroSection />
        <PainSection />
        <SolutionsSection />
        <MethodSections />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </div>
  );
}
