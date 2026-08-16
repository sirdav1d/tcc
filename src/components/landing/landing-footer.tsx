import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { LANDING_NAV_ITEMS } from "@/constants/landing";

export function LandingFooter() {
  return (
    <footer className="border-t px-6 py-10">
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1fr_auto_auto]">
        <div className="max-w-sm space-y-3">
          <BrandMark />
          <p className="text-sm text-muted-foreground">
            Simulação e treinamento comercial para preparar, acompanhar, avaliar e decidir.
          </p>
        </div>
        <nav aria-label="Seções da landing" className="grid content-start gap-2 text-sm">
          {LANDING_NAV_ITEMS.map((item) => (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Acesso à plataforma" className="grid content-start gap-2 text-sm">
          <Link href="/auth">Criar conta</Link>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t pt-5 text-xs text-muted-foreground">
        © 2026 Serious Game SDR · Projeto acadêmico de Engenharia de Software
      </div>
    </footer>
  );
}
