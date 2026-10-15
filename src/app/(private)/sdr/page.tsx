import { AppShell } from "@/components/layout/app-shell";
import { LevelZeroModalExperience } from "@/components/simulation/level-zero-modal-experience";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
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
      />
    );
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-7xl px-4 py-8">
        <div className="mb-8">
          <p className="text-sm text-muted-foreground">{actor.user.fullName}</p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            Arena de treino SDR
          </h1>
        </div>
        <SimulationWorkspace
          demoMode={actor.demoMode}
          initialJourney={journey}
          userRole={actor.user.role}
        />
      </main>
    </AppShell>
  );
}
