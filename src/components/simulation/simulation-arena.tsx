import { AppShell } from "@/components/layout/app-shell";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import type { UserJourney, UserRole } from "@/types/domain";

export function SimulationArena({ initialJourney, displayName, demoMode, userRole }: {
  initialJourney: UserJourney; displayName: string; demoMode?: boolean; userRole?: UserRole;
}) {
  return <AppShell>
    <main className="mx-auto w-full max-w-7xl px-4 py-8">
      <div className="mb-8">
        <p className="text-sm text-muted-foreground">{displayName}</p>
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">Arena de treino SDR</h1>
      </div>
      <SimulationWorkspace demoMode={demoMode} initialJourney={initialJourney} userRole={userRole} />
    </main>
  </AppShell>;
}
