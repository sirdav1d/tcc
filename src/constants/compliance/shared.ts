import { PUBLIC_CONTACT_EMAIL } from "@/constants/contact";
import type { ComplianceSection } from "@/types/compliance";

export const COMPLIANCE_REVISION = { iso: "2026-10-20", label: "20 de outubro de 2026" } as const;

export const COMPLIANCE_CONTACT_SECTION: ComplianceSection = {
  id: "contato",
  title: "Contato",
  paragraphs: [
    "A cernify é desenvolvida por David Diniz dos Santos. Para dúvidas sobre o serviço, solicitações de privacidade, participação em pesquisas ou relatos de segurança, utilize o e-mail abaixo. O perfil profissional identifica o responsável pelo projeto.",
  ],
  links: [
    { label: PUBLIC_CONTACT_EMAIL, href: `mailto:${PUBLIC_CONTACT_EMAIL}` },
    { label: "David Diniz dos Santos no LinkedIn", href: "https://www.linkedin.com/in/david-dev-/" },
  ],
};
