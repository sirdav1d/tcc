import Link from "next/link";
import { FaqSection } from "@/components/landing/faq-section";
import { FinalCtaSection } from "@/components/landing/final-cta-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Separator } from "@/components/ui/separator";
import { COMPLIANCE_REVISION } from "@/constants/compliance/shared";
import type { ComplianceDocument, ComplianceSection } from "@/types/compliance";

export function DocumentPage({ document }: { document: ComplianceDocument }) {
  return <div className="landing-home" id="topo">
    <main>
      <article className="page-container compliance-document" aria-labelledby="document-title">
        <div className="compliance-document-header">
          <h1 id="document-title">{document.title}</h1>
          <p className="compliance-description">{document.description}</p>
          <p className="compliance-revision">Atualizado em <time dateTime={COMPLIANCE_REVISION.iso}>{COMPLIANCE_REVISION.label}</time></p>
        </div>
        <div className="compliance-document-layout">
          <nav className="compliance-index" aria-label="Neste documento">
            <p>Neste documento</p>
            <ol>{document.sections.map(section => <li key={section.id}><Link href={`#${section.id}`}>{section.title}</Link></li>)}</ol>
          </nav>
          <div className="compliance-body">
            <div className="compliance-introduction">{document.introduction.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
            <Separator />
            {document.sections.map((section, index) => <DocumentSection key={section.id} section={section} number={index + 1} />)}
          </div>
        </div>
      </article>
      <FaqSection />
      <FinalCtaSection />
    </main>
    <LandingFooter />
  </div>;
}

function DocumentSection({ section, number }: { section: ComplianceSection; number: number }) {
  const headingId = `${section.id}-title`;
  return <section id={section.id} aria-labelledby={headingId}>
    <h2 id={headingId}>{number}. {section.title}</h2>
    {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    {section.items && <ul>{section.items.map(item => <li key={item}>{item}</li>)}</ul>}
    {section.links && <ul className="compliance-links">{section.links.map(link => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}</ul>}
  </section>;
}
