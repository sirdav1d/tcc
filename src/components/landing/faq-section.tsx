import { Minus, Plus } from "lucide-react";
import { LandingHeading } from "@/components/landing/landing-heading";
import { LANDING_FAQ_ITEMS } from "@/constants/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

export function FaqSection() {
  return (
    <section className="page-container landing-faq" id="duvidas" aria-labelledby="faq-title">
      <LandingHeading title="Do primeiro treino," complement="ao dia a dia do time." id="faq-title" />
      <div className="landing-faq-list">
        {LANDING_FAQ_ITEMS.map((item, index) => (
          <details name="landing-faq" key={item.id} open={index === 0}>
            <summary><h3>{preventOrphan(item.question)}</h3><Plus className="landing-faq-plus" aria-hidden="true" /><Minus className="landing-faq-minus" aria-hidden="true" /></summary>
            <p>{preventOrphan(item.answer)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
