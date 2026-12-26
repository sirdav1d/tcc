"use server";

import { requireActionActor } from "@/lib/auth/action-guard";
import { generateLevelTwoMaterial } from "@/lib/ai/level-two-material";
import { readLevelTwoMaterial, saveLevelTwoMaterial } from "@/lib/supabase/level-two-material-store";
import { getTenantConfig } from "@/lib/supabase/read-store";
import { levelTwoMaterialSchema } from "@/lib/validation/level-two-material";
import { buildLevelTwoMaterialView, isCurrentLevelTwoMaterial } from "@/helpers/game/level-two-material";
import type { LevelTwoMaterialContent, LevelTwoMaterialView } from "@/types/level-two-material";

// Never fails for the seller: any problem with the company material shows the generic examples.
export async function loadLevelTwoMaterialAction(): Promise<LevelTwoMaterialView> {
  const actor = await requireActionActor("sdr");
  if (actor.demoMode) return buildLevelTwoMaterialView(null);
  try {
    const config = await getTenantConfig(actor);
    const stored = await readLevelTwoMaterial(actor.tenant.id);
    if (stored && isCurrentLevelTwoMaterial(stored.configVersion, config.updatedAt)) {
      const current = levelTwoMaterialSchema.safeParse(stored.content);
      if (current.success) return buildLevelTwoMaterialView(current.data);
    }
    const generated = await generateLevelTwoMaterial(config, actor);
    if (!generated.ok) return buildLevelTwoMaterialView(null);
    await storeQuietly(actor.tenant.id, config.updatedAt, generated.content);
    return buildLevelTwoMaterialView(generated.content);
  } catch {
    return buildLevelTwoMaterialView(null);
  }
}

// A failed write only means the next visit generates again, so the generated material is still shown now.
async function storeQuietly(tenantId: string, configVersion: string, content: LevelTwoMaterialContent) {
  try {
    await saveLevelTwoMaterial({ tenantId, configVersion, content });
  } catch { /* The next visit generates again. */ }
}
