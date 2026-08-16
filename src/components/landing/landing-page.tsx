import { HeroSection } from "@/components/landing/hero-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LevelJourney } from "@/components/landing/level-journey";
import { ProcessSection } from "@/components/landing/process-section";
import { SimulationSection } from "@/components/landing/simulation-section";
import { WaitlistSection } from "@/components/landing/waitlist-section";

export function LandingPage() {
  return (
    <>
      <main className="bg-background text-foreground">
        <HeroSection />
        <ProcessSection />
        <SimulationSection />
        <LevelJourney />
        <WaitlistSection />
      </main>
      <LandingFooter />
    </>
  );
}
