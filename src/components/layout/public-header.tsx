import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";

export function PublicHeader() {
  return (
    <header className="site-header page-container">
      <div className="surface-inverted grid h-(--header-height) grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 rounded-b-xl px-3 py-4 sm:px-5 md:flex md:justify-between md:px-8">
        <Link aria-label="Página inicial" className="shrink-0" href="/">
          <BrandMark />
        </Link>
        <nav aria-label="Navegação pública" className="order-3 col-span-2 flex w-full gap-5 overflow-x-auto text-sm md:order-none md:w-auto md:flex-1 md:pl-7">
          <Link className="whitespace-nowrap transition-colors hover:text-foreground" href="/#metodo">Como funciona</Link>
          <Link className="whitespace-nowrap transition-colors hover:text-foreground" href="/#trilha">Trilha</Link>
          <Link className="whitespace-nowrap transition-colors hover:text-foreground" href="/#evidencias">Evidências</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild className="hidden sm:inline-flex" size="sm" variant="ghost">
            <Link href="/auth">Entrar</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/auth">
              <span className="sm:hidden">Começar</span>
              <span className="hidden sm:inline">Começar grátis</span>
              <ArrowRight className="hidden sm:block" data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
