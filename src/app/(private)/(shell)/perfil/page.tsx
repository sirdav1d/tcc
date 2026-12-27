import { LoadedPage } from "@/components/brand/loaded-page";
import { PageHeading } from "@/components/layout/page-heading";
import { ProfileForms } from "@/components/profile/profile-forms";
import { ProfileAvatarForm } from "@/components/profile/profile-avatar-form";
import { PersonalAiUsage } from "@/components/profile/personal-ai-usage";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getPersonalAiUsageReport } from "@/lib/supabase/ai-usage-report";
import type { PersonalAiUsageReport } from "@/types/ai-usage";
import { PERSONAL_AI_PROVIDER_ENABLED } from "@/constants/ai-usage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Perfil" };

export default async function ProfilePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageActor("sdr", "/perfil");
  const params = await searchParams;
  const requestedPage = typeof params.page === "string" ? Number(params.page) : 1;
  const usage = PERSONAL_AI_PROVIDER_ENABLED ? await loadUsageReport(actor, requestedPage) : null;

  return (
    <LoadedPage><main className="private-page">
      <PageHeading title="Perfil" />
      <ProfileAvatarForm demoMode={actor.demoMode} avatarId={actor.user.avatarId} />
      <ProfileForms demoMode={actor.demoMode} email={actor.user.email} fullName={actor.user.fullName} />
      {usage && <PersonalAiUsage demoMode={actor.demoMode} report={usage.report} reportError={usage.error} />}
    </main></LoadedPage>
  );
}

async function loadUsageReport(actor: Awaited<ReturnType<typeof requirePageActor>>, page: number): Promise<{
  report: PersonalAiUsageReport | null;
  error: string | null;
}> {
  try {
    const report = await getPersonalAiUsageReport(actor, page);
    const lastPage = Math.max(1, Math.ceil(report.totalRecords / report.pageSize));
    if (report.page > lastPage) {
      return { report: await getPersonalAiUsageReport(actor, lastPage), error: null };
    }
    return { report, error: null };
  } catch {
    return { report: null, error: "Não foi possível confirmar seu consumo de IA agora." };
  }
}
