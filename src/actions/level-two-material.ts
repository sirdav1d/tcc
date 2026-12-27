"use server";

import type { ZodType } from "zod";
import { requireActionActor } from "@/lib/auth/action-guard";
import { generateLevelThreeMaterial, generateLevelTwoMaterial, type MaterialGeneration } from "@/lib/ai/level-two-material";
import { readLevelTwoMaterial, saveLevelTwoMaterial } from "@/lib/supabase/level-two-material-store";
import { getTenantConfig } from "@/lib/supabase/read-store";
import { levelThreeMaterialSchema, levelTwoMaterialSchema } from "@/lib/validation/level-two-material";
import { buildLevelThreeMaterialView, buildLevelTwoMaterialView, isCurrentLevelTwoMaterial } from "@/helpers/game/level-two-material";
import type { CurrentActor } from "@/types/auth";
import type { TenantConfig } from "@/types/domain";
import type { LevelMaterialContent, LevelTwoMaterialView, LevelThreeMaterialContent, LevelTwoMaterialContent, MaterialLevelId } from "@/types/level-two-material";

// The per-level part of the material: its stored shape, its generation and its view.
type MaterialLevel<T extends LevelMaterialContent> = {
  levelId: MaterialLevelId;
  schema: ZodType<T>;
  generate: (config: TenantConfig, actor: CurrentActor) => Promise<MaterialGeneration<T>>;
  view: (content: T | null) => LevelTwoMaterialView;
};

// The generators are called through arrows so that a module mock without the other level does not break this one.
const LEVEL_TWO: MaterialLevel<LevelTwoMaterialContent> = {
  levelId: 2,
  schema: levelTwoMaterialSchema,
  generate: (config, actor) => generateLevelTwoMaterial(config, actor),
  view: buildLevelTwoMaterialView,
};

const LEVEL_THREE: MaterialLevel<LevelThreeMaterialContent> = {
  levelId: 3,
  schema: levelThreeMaterialSchema,
  generate: (config, actor) => generateLevelThreeMaterial(config, actor),
  view: buildLevelThreeMaterialView,
};

// Never fails for the seller: any problem with the company material shows the generic texts.
export async function loadLevelTwoMaterialAction(levelId: MaterialLevelId = 2): Promise<LevelTwoMaterialView> {
  const actor = await requireActionActor("sdr");
  // Any value other than 3 is level two, so a forged level can only read the level two material.
  return levelId === 3 ? loadMaterial(LEVEL_THREE, actor) : loadMaterial(LEVEL_TWO, actor);
}

async function loadMaterial<T extends LevelMaterialContent>(material: MaterialLevel<T>, actor: CurrentActor): Promise<LevelTwoMaterialView> {
  if (actor.demoMode) return material.view(null);
  try {
    const config = await getTenantConfig(actor);
    const stored = await readLevelTwoMaterial(actor.tenant.id, material.levelId);
    if (stored && isCurrentLevelTwoMaterial(stored.configVersion, config.updatedAt)) {
      const current = material.schema.safeParse(stored.content);
      if (current.success) return material.view(current.data);
    }
    const generated = await material.generate(config, actor);
    if (!generated.ok) return material.view(null);
    await storeQuietly(actor.tenant.id, material.levelId, config.updatedAt, generated.content);
    return material.view(generated.content);
  } catch {
    return material.view(null);
  }
}

// A failed write only means the next visit generates again, so the generated material is still shown now.
async function storeQuietly(tenantId: string, levelId: MaterialLevelId, configVersion: string, content: LevelMaterialContent) {
  try {
    await saveLevelTwoMaterial({ tenantId, levelId, configVersion, content });
  } catch { /* The next visit generates again. */ }
}
