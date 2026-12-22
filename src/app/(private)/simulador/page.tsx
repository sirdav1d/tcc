import { SIMULATOR_PATH } from "@/constants/simulation";
import { LevelZeroModalExperience } from "@/components/simulation/level-zero-modal-experience";
import { SimulationWorkspace } from "@/components/simulation/simulation-workspace";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getActiveAttempt } from "@/lib/supabase/simulation-store";
import { getOrCreateUserJourney, getTenantConfig } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function SimulatorPage() {
  const actor = await requirePageActor("sdr", SIMULATOR_PATH);
  const attempt = actor.demoMode ? null : await getActiveAttempt(actor);
  const [journey, tenantConfig] = await Promise.all([getOrCreateUserJourney(actor), getTenantConfig(actor)]);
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
    <main className="private-page">
      <SimulationWorkspace
        canTestAllLevels={actor.user.role === "admin"}
        seller={{ name: actor.user.fullName, company: actor.tenant.name }}
        initialJourney={journey}
        initialAttempt={activeAttempt}
        companyContext={{
          market: tenantConfig.market,
          icpCriteria: tenantConfig.icpCriteria,
          canConfigure: actor.user.role === "admin",
          productPainPoints: tenantConfig.productPainPoints,
          commonObjections: tenantConfig.commonObjections,
          averageTicket: tenantConfig.averageTicket,
          decisionCriteria: tenantConfig.decisionCriteria,
        }}
      />
    </main>
  );
}
