"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { preventOrphan } from "@/helpers/prevent-orphan";

type SolutionItem = { id: string; title: string; description: string };

export function SolutionAccordion({ items, panels }: { items: readonly SolutionItem[]; panels: readonly ReactNode[] }) {
  const [active, setActive] = useState(items[0].id);
  const prefix = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const targets: Record<string, number> = { ArrowDown: (index + 1) % items.length, ArrowUp: (index + items.length - 1) % items.length, Home: 0, End: items.length - 1 };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  }

  return (
    <div className="landing-solutions-grid" id="simulacao">
      <div className="landing-solution-list">
        {items.map((item, index) => (
          <article className="landing-solution" data-active={active === item.id} key={item.id}>
            <h3>
              <button aria-controls={`${prefix}-${item.id}-panel`} aria-expanded={active === item.id} id={`${prefix}-${item.id}-trigger`} onClick={() => setActive(item.id)} onKeyDown={(event) => navigate(event, index)} ref={(node) => { buttons.current[index] = node; }} type="button">
                <span>{preventOrphan(item.title)}</span>
                <span className="landing-solution-icon">{active === item.id ? <Minus aria-hidden="true" /> : <Plus aria-hidden="true" />}</span>
              </button>
            </h3>
            {active === item.id && <p>{preventOrphan(item.description)}</p>}
          </article>
        ))}
      </div>
      <div className="landing-solution-previews">
        {items.map((item, index) => (
          <div aria-labelledby={`${prefix}-${item.id}-trigger`} hidden={active !== item.id} id={`${prefix}-${item.id}-panel`} key={item.id} role="region">
            {active === item.id ? panels[index] : null}
          </div>
        ))}
      </div>
    </div>
  );
}
