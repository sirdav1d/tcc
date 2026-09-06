import { TenantConfigForm } from "@/components/admin/tenant-config-form";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getTenantConfig } from "@/lib/supabase/store";
import { createTenantConfigDraft } from "@/helpers/tenant-config/brief";

export const dynamic = "force-dynamic";

export default async function TenantConfigPage() {
  const actor = await requirePageActor("admin", "/dashboard/configuracao");
  const config = await getTenantConfig(actor);

  return (
    <main className="w-full min-w-0 p-4 lg:h-[calc(100dvh-var(--app-header-height))] lg:overflow-hidden lg:p-6">
      <TenantConfigForm initialDraft={createTenantConfigDraft(config)} />
    </main>
  );
}
