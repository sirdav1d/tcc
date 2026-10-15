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
    <main className="w-full min-w-0 p-4 lg:flex lg:h-[calc(100dvh-var(--app-header-height))] lg:flex-col lg:overflow-hidden lg:p-6">
      <TenantConfigForm initialDraft={createTenantConfigDraft(config)} />
    </main>
  );
}
