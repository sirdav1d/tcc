"use client";

import { useId, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { preventOrphan } from "@/helpers/prevent-orphan";

type SolutionItem = { id: string; title: string; description: string };

export function SolutionAccordion({ items, panels }: { items: readonly SolutionItem[]; panels: readonly ReactNode[] }) {
  const [active, setActive] = useState(items[0].id);
  const prefix = useId();
  const reducedMotion = useReducedMotion();

  return (
    <div className="landing-solutions-grid" id="simulacao">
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
        {items.map((item, index) => (
          <div aria-labelledby={`${prefix}-${item.id}-trigger`} hidden={active !== item.id} id={`${prefix}-${item.id}-panel`} key={item.id} role="region">
            {active === item.id ? <motion.div key={active} initial={reducedMotion ? false : { opacity: 0, transform: "translateY(8px)" }} animate={{ opacity: 1, transform: "translateY(0)" }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>{panels[index]}</motion.div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
