import { PageHeading } from "@/components/layout/page-heading";
import { ProfileForms } from "@/components/profile/profile-forms";
import { PersonalAiUsage } from "@/components/profile/personal-ai-usage";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getPersonalAiUsageReport } from "@/lib/supabase/ai-usage-report";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageActor("sdr", "/perfil");
  const params = await searchParams;
  const requestedPage = typeof params.page === "string" ? Number(params.page) : 1;
  const usage = await loadUsageReport(actor, requestedPage);

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8">
      <PageHeading eyebrow={actor.tenant.name} title="Perfil" />
      <ProfileForms demoMode={actor.demoMode} email={actor.user.email} fullName={actor.user.fullName} />
      <PersonalAiUsage demoMode={actor.demoMode} report={usage.report} reportError={usage.error} />
    </main>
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
