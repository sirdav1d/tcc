import { HeroSection } from "@/components/landing/hero-section";
import { LevelJourney } from "@/components/landing/level-journey";
import { ProcessSection } from "@/components/landing/process-section";
import { SimulationSection } from "@/components/landing/simulation-section";

export function LandingPage() {
  return (
    <main className="bg-background text-foreground">
      <HeroSection />
      <ProcessSection />
      <SimulationSection />
      <LevelJourney />
    </main>
  );
}
