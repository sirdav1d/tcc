import { Minus, Plus } from "lucide-react";
import { LandingHeading } from "@/components/landing/landing-heading";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { LANDING_FAQ_ITEMS } from "@/constants/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

export function FaqSection() {
  return (
    <section className="page-container landing-faq" id="duvidas" aria-labelledby="faq-title">
      <LandingHeading title="Do primeiro treino," complement="ao dia a dia do time." id="faq-title" />
      <Accordion className="landing-faq-list" type="single" collapsible defaultValue={String(LANDING_FAQ_ITEMS[0].id)}>
        {LANDING_FAQ_ITEMS.map((item) => (
          <AccordionItem value={String(item.id)} key={item.id}>
            <AccordionTrigger icon={<span className="landing-faq-icon"><Plus className="landing-faq-plus" aria-hidden="true" /><Minus className="landing-faq-minus" aria-hidden="true" /></span>}>
              {preventOrphan(item.question)}
            </AccordionTrigger>
            <AccordionContent><p>{preventOrphan(item.answer)}</p></AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
