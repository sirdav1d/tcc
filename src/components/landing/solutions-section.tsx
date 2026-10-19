import { LandingHeading } from "@/components/landing/landing-heading";
import { LiveConversationDemo } from "@/components/landing/live-conversation-demo";
import { SolutionAccordion } from "@/components/landing/solution-accordion";
import { FeedbackPreview, HandoffPreview } from "@/components/landing/solution-previews";
import { LANDING_SOLUTIONS } from "@/constants/landing";

export function SolutionsSection() {
  return (
    <section className="landing-solutions" id="como-funciona" aria-labelledby="solutions-title">
      <div className="page-container">
        <LandingHeading title="Veja onde seu time precisa melhorar." complement="Excelência é um hábito, não um ato." id="solutions-title" />
        <SolutionAccordion items={LANDING_SOLUTIONS} panels={[
          <LiveConversationDemo key="qualification" />,
          <LiveConversationDemo key="objections" variant="objections" />,
          <HandoffPreview key="handoff" />,
          <FeedbackPreview key="feedback" />,
        ]} />
      </div>
    </section>
  );
}
