import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import type { LevelTwoMaterialContent } from "@/types/level-two-material";

export type StoredLevelTwoMaterial = { configVersion: string; content: unknown };

export async function readLevelTwoMaterial(tenantId: string): Promise<StoredLevelTwoMaterial | null> {
  const { data, error } = await createAdminSupabaseClient()
    .from("level_two_material")
    .select("config_version, content")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new Error("Falha ao ler o material do Nível 2.");
  if (!data) return null;
  return { configVersion: data.config_version, content: data.content };
}

export async function saveLevelTwoMaterial({ tenantId, configVersion, content }: { tenantId: string; configVersion: string; content: LevelTwoMaterialContent }) {
  const { error } = await createAdminSupabaseClient()
    .from("level_two_material")
    .upsert({ tenant_id: tenantId, config_version: configVersion, content }, { onConflict: "tenant_id" });
  if (error) throw new Error("Falha ao gravar o material do Nível 2.");
}
