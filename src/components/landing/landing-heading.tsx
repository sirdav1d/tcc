import { preventOrphan } from "@/helpers/prevent-orphan";

export function LandingHeading({ title, complement, id }: { title: string; complement: string; id?: string }) {
  return (
    <h2 className="landing-heading" id={id}>
      <span>{preventOrphan(title)}</span>
      <span className="landing-heading-complement">{preventOrphan(complement)}</span>
    </h2>
  );
}
