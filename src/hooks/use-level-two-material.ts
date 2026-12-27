"use client";

import { useEffect, useState } from "react";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { buildGenericMaterialView } from "@/helpers/game/level-two-material";
import type { LevelTwoMaterialView, MaterialLevelId } from "@/types/level-two-material";

export type LevelTwoMaterialState = { status: "idle" } | { status: "loading" } | { status: "ready"; view: LevelTwoMaterialView };

const IDLE: LevelTwoMaterialState = { status: "idle" };
const LOADING: LevelTwoMaterialState = { status: "loading" };

// Only levels two and three load company material. Other levels keep their fixed warmup and briefing.
export function useLevelTwoMaterial(levelId: MaterialLevelId | null): LevelTwoMaterialState {
  const [loaded, setLoaded] = useState<{ levelId: MaterialLevelId; view: LevelTwoMaterialView } | null>(null);
  useEffect(() => {
    if (levelId === null) return;
    let active = true;
    const ready = (view: LevelTwoMaterialView) => { if (active) setLoaded({ levelId, view }); };
    loadLevelTwoMaterialAction(levelId).then(ready, () => ready(buildGenericMaterialView(levelId)));
    return () => { active = false; };
  }, [levelId]);
  if (levelId === null) return IDLE;
  // A view of the other level is never shown while this level loads.
  if (loaded?.levelId !== levelId) return LOADING;
  return { status: "ready", view: loaded.view };
}
