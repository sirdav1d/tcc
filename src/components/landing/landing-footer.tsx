import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { LANDING_FOOTER_GROUPS } from "@/constants/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

export function LandingFooter() {
  return (
    <footer className="page-container landing-footer">
      <div className="surface-inverted landing-footer-card">
        <div className="landing-footer-grid">
          <div className="landing-footer-brand">
            <Link href="/" aria-label="Página inicial"><BrandMark /></Link>
            <p>{preventOrphan("Treinamento comercial personalizado para os desafios do seu negócio.")}</p>
          </div>
          <div className="landing-footer-links">
            {LANDING_FOOTER_GROUPS.map((group) => <nav aria-label={group.label} key={group.label}>{group.links.map((link) => <Link href={link.href} key={link.label} prefetch={link.href.startsWith("/#")}>{preventOrphan(link.label)}</Link>)}</nav>)}
          </div>
        </div>
        <Separator className="landing-footer-divider" />
        <div className="landing-footer-bottom">
          <p>© 2026 cernify. Todos os direitos reservados.</p>
          <Button asChild variant="link-muted" size="inline-sm"><Link href="#topo">Voltar ao topo <ArrowUp data-icon="inline-end" aria-hidden="true" /></Link></Button>
        </div>
      </div>
    </footer>
  );
}
