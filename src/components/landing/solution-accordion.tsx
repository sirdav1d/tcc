"use client";

import { useId, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { preventOrphan } from "@/helpers/prevent-orphan";
import { FADE_BLUR_TRANSITION, FADE_BLUR_VARIANTS } from "@/constants/motion";

type SolutionItem = { id: string; title: string; description: string };

export function SolutionAccordion({ items, panels }: { items: readonly SolutionItem[]; panels: readonly ReactNode[] }) {
  const [active, setActive] = useState(items[0].id);
  const prefix = useId();
  const reducedMotion = useReducedMotion();
  const activeIndex = items.findIndex((item) => item.id === active);

  return (
    <div className="landing-solutions-grid">
      <Accordion className="landing-solution-list" type="single" value={active} onValueChange={setActive}>
        {items.map((item) => (
          <AccordionItem className="landing-solution" data-active={active === item.id} key={item.id} value={item.id}>
            <AccordionTrigger id={`${prefix}-${item.id}-trigger`} icon={<span className="landing-solution-icon">{active === item.id ? <Minus aria-hidden="true" /> : <Plus aria-hidden="true" />}</span>}>
              <span>{preventOrphan(item.title)}</span>
            </AccordionTrigger>
            <AccordionContent aria-labelledby={`${prefix}-${item.id}-trigger`} className="landing-solution-description" role="group"><p>{preventOrphan(item.description)}</p></AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <div className="landing-solution-previews">
        <AnimatePresence key={String(reducedMotion)} initial={false} mode="wait">
          <SolutionPreviewPanel key={reducedMotion ? "static" : active} id={`${prefix}-${active}-panel`} labelledBy={`${prefix}-${active}-trigger`} reducedMotion={reducedMotion}>
            {panels[activeIndex]}
          </SolutionPreviewPanel>
        </AnimatePresence>
      </div>
    </div>
  );
}

function SolutionPreviewPanel({ id, labelledBy, reducedMotion, children }: { id: string; labelledBy: string; reducedMotion: boolean; children: ReactNode }) {
  const isPresent = useIsPresent();
  return (
    <motion.div id={id} role="region" aria-labelledby={labelledBy} inert={!isPresent} aria-hidden={!isPresent || undefined} variants={FADE_BLUR_VARIANTS} initial="hidden" animate="visible" exit="hidden" transition={reducedMotion ? { duration: 0 } : FADE_BLUR_TRANSITION}>
      {children}
    </motion.div>
  );
}
