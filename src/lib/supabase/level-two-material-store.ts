import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import type { LevelMaterialContent, MaterialLevelId } from "@/types/level-two-material";

export type StoredLevelTwoMaterial = { configVersion: string; content: unknown };

export async function readLevelTwoMaterial(tenantId: string, levelId: MaterialLevelId): Promise<StoredLevelTwoMaterial | null> {
  const { data, error } = await createAdminSupabaseClient()
    .from("level_two_material")
    .select("config_version, content")
    .eq("tenant_id", tenantId)
    .eq("level_id", levelId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao ler o material do Nível ${levelId}.`);
  if (!data) return null;
  return { configVersion: data.config_version, content: data.content };
}

export async function saveLevelTwoMaterial({ tenantId, levelId, configVersion, content }: { tenantId: string; levelId: MaterialLevelId; configVersion: string; content: LevelMaterialContent }) {
  const { error } = await createAdminSupabaseClient()
    .from("level_two_material")
    .upsert({ tenant_id: tenantId, level_id: levelId, config_version: configVersion, content }, { onConflict: "tenant_id,level_id" });
  if (error) throw new Error(`Falha ao gravar o material do Nível ${levelId}.`);
}
