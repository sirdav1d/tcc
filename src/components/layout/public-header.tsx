import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { PublicMobileNav } from "@/components/layout/public-mobile-nav";
import { Button } from "@/components/ui/button";
import { LANDING_NAV_ITEMS } from "@/constants/landing";

export function PublicHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/80 bg-background/95 backdrop-blur-[8px]">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
        <Link aria-label="Serious Game SDR" className="justify-self-start" href="/">
          <span className="hidden sm:inline-flex">
            <BrandMark />
          </span>
          <span className="inline-flex sm:hidden">
            <BrandMark compact />
          </span>
        </Link>
        <nav aria-label="Navegação principal" className="hidden items-center gap-1 lg:flex">
          {LANDING_NAV_ITEMS.map((item) => (
            <Button asChild key={item.href} size="sm" variant="ghost">
              <Link href={item.href}>{item.label}</Link>
            </Button>
          ))}
        </nav>
        <div className="flex items-center gap-2 justify-self-end">
          <Button asChild className="hidden md:inline-flex" size="sm" variant="ghost">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/auth">Criar conta grátis</Link>
          </Button>
          <PublicMobileNav />
        </div>
      </div>
    </header>
  );
}
