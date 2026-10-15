import { PageHeading } from "@/components/layout/page-heading";
import { TenantConfigForm } from "@/components/admin/tenant-config-form";
import { COMPANY_CONTEXT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { createTenantConfigDraft } from "@/helpers/tenant-config/brief";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getTenantConfig } from "@/lib/supabase/read-store";

export const dynamic = "force-dynamic";
export const metadata = { title: COMPANY_CONTEXT_LABEL };

export default async function CompanyContextPage() {
  const actor = await requirePageActor("admin", COMPANY_CONTEXT_PATH);
  const config = await getTenantConfig(actor);

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-8 lg:flex lg:h-[calc(100dvh-var(--header-height))] lg:flex-col lg:overflow-hidden">
      <PageHeading eyebrow={actor.tenant.name} title={COMPANY_CONTEXT_LABEL} />
      <TenantConfigForm initialDraft={createTenantConfigDraft(config)} />
    </main>
  );
}
