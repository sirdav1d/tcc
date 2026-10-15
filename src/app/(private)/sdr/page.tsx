import { AppShell } from "@/components/layout/app-shell";
import { LevelZeroModalExperience } from "@/components/simulation/level-zero-modal-experience";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getActiveAttempt } from "@/lib/supabase/simulation-store";
import { getOrCreateUserJourney } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function SdrPage() {
  const actor = await requirePageActor("sdr", "/sdr");
  const attempt = actor.demoMode ? null : await getActiveAttempt(actor);
  const journey = await getOrCreateUserJourney(actor);
  const activeAttempt = attempt?.status === "active" &&
    attempt.levelId === journey.currentLevel &&
    attempt.phase === journey.phase
    ? attempt
    : null;

  if (journey.currentLevel === 0 && actor.user.role !== "admin") {
    return (
      <LevelZeroModalExperience />
    );
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-6">
        <SimulationWorkspace
          canTestAllLevels={actor.user.role === "admin"}
          initialJourney={journey}
          initialAttempt={activeAttempt}
        />
      </main>
    </AppShell>
  );
}
