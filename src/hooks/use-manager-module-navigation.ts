"use client";

import { useRef, useState, useTransition, type RefObject } from "react";
import { setPhaseAction } from "@/actions/game";
import type { GameLevelId, UserJourney } from "@/types/domain";
import type { WorkspaceAuthorityHandle } from "@/types/simulation-ui";

export function useManagerModuleNavigation(journey: UserJourney, activeRef: RefObject<WorkspaceAuthorityHandle | null>, onJourneyChanged: (journey: UserJourney) => void) {
  const [isCatalogOpen, setCatalogOpen] = useState(true);
  const [pending, startTransition] = useTransition();
  const [openingLevel, setOpeningLevel] = useState<GameLevelId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const origin = useRef<HTMLElement | null>(null);

  function openCatalog() {
    setError(null);
    setCatalogOpen(true);
    requestAnimationFrame(() => { if (origin.current?.isConnected) origin.current.focus(); });
  }

  // The module takes the place of the catalog on the same page, and on a phone the last levels are far down.
  function closeCatalog(onOpened?: () => void) {
    setCatalogOpen(false);
    window.scrollTo(0, 0);
    onOpened?.();
  }

  function openModule(levelId: Exclude<GameLevelId, 0>, trigger: HTMLElement, onOpened?: () => void) {
    if (pending) return;
    const active = activeRef.current;
    origin.current = trigger;
    setError(null);
    const current = active?.read();
    const currentLevel = current?.attempt?.levelId ?? (current?.journey ?? journey).currentLevel;
    if (currentLevel === levelId) {
      closeCatalog(onOpened);
      return;
    }
    if (active?.isBusy()) { setError("Aguarde a conclusão da operação atual para abrir outro módulo."); return; }
    setOpeningLevel(levelId);
    startTransition(async () => {
      try {
        await active?.prepareDeparture();
        const authority = active?.read().journey ?? journey;
        const result = await setPhaseAction({ action: "set-phase", levelId, phase: "briefing", expectedJourneyVersion: authority.version, adminOverride: true });
        if ("journey" in result) onJourneyChanged(result.journey);
        if (result.ok) closeCatalog(onOpened);
        else setError(result.error);
      } catch { setError("Não foi possível abrir o módulo. Salve ou resolva as alterações de CRM antes de tentar novamente."); }
      finally { setOpeningLevel(null); }
    });
  }

  return { isCatalogOpen, pending, openingLevel, error, openCatalog, openModule };
}
