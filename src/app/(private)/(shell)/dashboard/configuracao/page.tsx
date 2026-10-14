import { TenantConfigAuditPanel } from "@/components/admin/tenant-config-audit-panel";
import { TenantConfigForm } from "@/components/admin/tenant-config-form";
import { requirePageActor } from "@/lib/auth/page-guard";
import {
  getTenantConfig,
  getTenantConfigAuditForActor,
} from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export default async function TenantConfigPage() {
  const actor = await requirePageActor("admin", "/dashboard/configuracao");
  const [config, auditEntries] = await Promise.all([
    getTenantConfig(actor),
    getTenantConfigAuditForActor(actor),
  ]);

  return (
      <main className="mx-auto w-full max-w-7xl px-4 py-8">
        <div className="mb-8">
          <p className="text-sm text-muted-foreground">Método de vendas</p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Método de vendas
          </h1>
        </div>
        <TenantConfigForm initialConfig={config} />
        <TenantConfigAuditPanel entries={auditEntries} />
      </main>
  );
}
