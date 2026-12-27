import { OverviewHelp } from "@/components/admin/overview-help";
import { TenantConfigForm } from "@/components/admin/tenant-config-form";
import { LoadedPage } from "@/components/brand/loaded-page";
import { PageHeading } from "@/components/layout/page-heading";
import { COMPANY_CONTEXT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { getProfileAvatar } from "@/helpers/profile-avatar";
import { createTenantConfigDraft } from "@/helpers/tenant-config/brief";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getTenantConfig } from "@/lib/supabase/read-store";

export const dynamic = "force-dynamic";
export const metadata = { title: COMPANY_CONTEXT_LABEL };

export default async function CompanyContextPage() {
  const actor = await requirePageActor("admin", COMPANY_CONTEXT_PATH);
  const config = await getTenantConfig(actor);

  return (
    <LoadedPage><main className="private-page lg:h-[calc(100dvh-var(--header-height))] lg:flex-none lg:overflow-hidden">
      <PageHeading title={COMPANY_CONTEXT_LABEL} titleAccessory={<OverviewHelp label="Como configurar o contexto da empresa">Conte sobre a empresa na conversa. O assistente organiza as informações no resumo; revise e salve para orientar os treinos da equipe.</OverviewHelp>} />
      <TenantConfigForm initialDraft={createTenantConfigDraft(config)} manager={{ name: actor.user.fullName, avatarSrc: getProfileAvatar(actor.user.avatarId)?.src }} />
    </main></LoadedPage>
  );
}
