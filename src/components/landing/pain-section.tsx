import { LandingHeading } from "@/components/landing/landing-heading";
import { LandingPhoto } from "@/components/landing/landing-photo";
import { LANDING_PAINS } from "@/constants/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

export function PainSection() {
  return (
    <section className="landing-pain" aria-labelledby="pain-title">
      <div className="page-container">
        <LandingHeading title="O primeiro treino do seu time" complement="não deveria ser com um cliente." id="pain-title" />
        <div className="landing-pain-grid">
          {LANDING_PAINS.map((pain, index) => (
            <article className={`landing-pain-item landing-pain-item-${index + 1}`} key={pain.title}>
              <h3>{preventOrphan(pain.title)}</h3>
              <p>{preventOrphan(pain.description)}</p>
            </article>
          ))}
          <div className="landing-pain-photo"><LandingPhoto scene="pain" /></div>
        </div>
      </div>
    </section>
  );
}
