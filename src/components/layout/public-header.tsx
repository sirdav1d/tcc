import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";

export function PublicHeader() {
  return (
    <header className="page-container">
      <div className="surface-inverted flex flex-wrap items-center justify-between gap-x-4 gap-y-4 rounded-b-[28px] px-4 py-5 sm:px-5 md:px-8">
        <Link aria-label="Página inicial" className="shrink-0" href="/">
          <BrandMark />
        </Link>
        <nav aria-label="Navegação pública" className="order-3 flex w-full gap-6 overflow-x-auto text-sm md:order-none md:w-auto md:flex-1 md:pl-7">
          <Link className="whitespace-nowrap transition-colors hover:text-brass" href="/#metodo">Como funciona</Link>
          <Link className="whitespace-nowrap transition-colors hover:text-brass" href="/#trilha">Trilha</Link>
          <Link className="whitespace-nowrap transition-colors hover:text-brass" href="/#evidencias">Evidências</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild className="hidden sm:inline-flex" size="sm" variant="ghost">
            <Link href="/auth">Entrar</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/auth">
              Começar grátis
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
