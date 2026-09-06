import { AppShell } from "@/components/layout/app-shell";
import { LevelZeroModalExperience } from "@/components/simulation/level-zero-modal-experience";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getOrCreateUserJourney } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function SdrPage() {
  const actor = await requirePageActor("sdr", "/sdr");
  const journey = await getOrCreateUserJourney(actor);

  if (journey.currentLevel === 0) {
    return (
      <LevelZeroModalExperience />
    );
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-6">
        <SimulationWorkspace
          demoMode={actor.demoMode}
          initialJourney={journey}
          userRole={actor.user.role}
        />
      </main>
    </AppShell>
  );
}
