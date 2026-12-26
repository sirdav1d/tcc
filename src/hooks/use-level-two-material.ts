"use client";

import { useEffect, useState } from "react";
import { loadLevelTwoMaterialAction } from "@/actions/level-two-material";
import { buildLevelTwoMaterialView } from "@/helpers/game/level-two-material";
import type { LevelTwoMaterialView } from "@/types/level-two-material";

export type LevelTwoMaterialState = { status: "idle" } | { status: "loading" } | { status: "ready"; view: LevelTwoMaterialView };

const IDLE: LevelTwoMaterialState = { status: "idle" };
const LOADING: LevelTwoMaterialState = { status: "loading" };

// Only level two loads the company material. Other levels keep their fixed warmup and briefing.
export function useLevelTwoMaterial(enabled: boolean): LevelTwoMaterialState {
  const [loaded, setLoaded] = useState<LevelTwoMaterialState>(LOADING);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const ready = (view: LevelTwoMaterialView) => { if (active) setLoaded({ status: "ready", view }); };
    loadLevelTwoMaterialAction().then(ready, () => ready(buildLevelTwoMaterialView(null)));
    return () => { active = false; };
  }, [enabled]);
  if (!enabled) return IDLE;
  return loaded;
}
