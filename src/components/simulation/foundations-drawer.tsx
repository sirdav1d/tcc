"use client";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Drawer, DrawerClose, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { LEVEL_ZERO_FOUNDATIONS_SUMMARY } from "@/constants/level-zero";
import { LEVELS } from "@/constants/levels";
import type { GameLevelId } from "@/types/domain";

export function FoundationsDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return <Drawer direction="bottom" open={open} onOpenChange={onOpenChange}>
    <DrawerContent className="h-[75dvh] max-h-[75dvh] data-[vaul-drawer-direction=bottom]:max-h-[75dvh]">
      <DrawerHeader className="pt-6 pb-8">
        <DrawerTitle className="text-2xl font-semibold">Fundamentos</DrawerTitle>
      </DrawerHeader>
      <ScrollArea className="min-h-0 flex-1" aria-label="Resumo dos fundamentos">
        {/* Balanced columns, so the summary fits the drawer on desktop without scrolling. */}
        <div className="mx-auto grid w-full max-w-3xl gap-x-16 gap-y-6 px-5 pb-2 lg:max-w-6xl lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <LevelConcepts levelId={1} title="Qualificação" />
            <LevelConcepts levelId={2} title="Diagnóstico" />
            <section aria-labelledby="foundations-crm-title" className="flex flex-col gap-2">
              <h3 id="foundations-crm-title" className="font-heading font-semibold">CRM</h3>
              <p className="text-sm leading-6">{LEVEL_ZERO_FOUNDATIONS_SUMMARY.crm}</p>
            </section>
          </div>
          <div className="flex flex-col gap-6">
            <section aria-labelledby="foundations-disc-title" className="flex flex-col gap-2">
              <h3 id="foundations-disc-title" className="font-heading font-semibold">DiSC</h3>
              <ul className="flex flex-col gap-1">
                {LEVEL_ZERO_FOUNDATIONS_SUMMARY.disc.map(({ profile, title, summary }) => <li key={profile} className="text-sm leading-6"><strong>{profile} · {title}:</strong> {summary}</li>)}
              </ul>
            </section>
            <section aria-labelledby="foundations-bant-title" className="flex flex-col gap-2">
              <h3 id="foundations-bant-title" className="font-heading font-semibold">BANT</h3>
              <ul className="flex flex-col gap-1">
                {LEVEL_ZERO_FOUNDATIONS_SUMMARY.bant.map(({ letter, title, summary }) => <li key={letter} className="text-sm leading-6"><strong>{letter} · {title}:</strong> {summary}</li>)}
              </ul>
            </section>
          </div>
        </div>
      </ScrollArea>
      <DrawerFooter className="pt-2">
        <DrawerClose asChild><Button className="w-fit self-center">Fechar</Button></DrawerClose>
      </DrawerFooter>
    </DrawerContent>
  </Drawer>;
}

function LevelConcepts({ levelId, title }: { levelId: GameLevelId; title: string }) {
  const titleId = `foundations-level-${levelId}-title`;
  return <section aria-labelledby={titleId} className="flex flex-col gap-2">
    <h3 id={titleId} className="font-heading font-semibold">{title}</h3>
    <ul className="flex flex-col gap-1">
      {LEVELS[levelId].briefing?.concepts.map(({ term, definition }) => <li key={term} className="text-sm leading-6"><strong>{term}:</strong> {definition}</li>)}
    </ul>
  </section>;
}
