import { SimulationArena } from "@/components/simulation/simulation-arena";
import { LevelZeroModalExperience } from "@/components/simulation/level-zero-modal-experience";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getOrCreateUserJourney, getTenantConfig } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function SdrPage() {
  const actor = await requirePageActor("sdr", "/sdr");
  const [journey, tenantConfig] = await Promise.all([
    getOrCreateUserJourney(actor),
    getTenantConfig(actor),
  ]);

  if (journey.currentLevel === 0) {
    return (
      <LevelZeroModalExperience
        salesFramework={tenantConfig.salesFramework}
        demoMode={actor.demoMode}
        displayName={actor.user.fullName}
      />
    );
  }

  return <SimulationArena demoMode={actor.demoMode} displayName={actor.user.fullName} initialJourney={journey} userRole={actor.user.role} />;
}
