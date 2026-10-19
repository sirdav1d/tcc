import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { LANDING_NAV_ITEMS } from "@/constants/landing";

export function PublicHeader() {
  return (
    <header className="page-container landing-header">
      <div className="landing-header-inner">
        <Link aria-label="Página inicial" className="landing-brand" href="/"><BrandMark /></Link>
        <nav aria-label="Navegação pública">
          {LANDING_NAV_ITEMS.map(({ href, label }) => <Link href={href} key={href}>{label}</Link>)}
        </nav>
        <Link className="landing-signin" href="/auth">Entrar <ArrowUpRight aria-hidden="true" /></Link>
      </div>
    </header>
  );
}
