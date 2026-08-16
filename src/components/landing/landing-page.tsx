import { HeroSection } from "@/components/landing/hero-section";
import { ProcessSection } from "@/components/landing/process-section";

export function LandingPage() {
  return (
    <main className="bg-background text-foreground">
      <HeroSection />
      <ProcessSection />
    </main>
  );
}
