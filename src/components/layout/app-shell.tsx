import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/actions/auth";
import { BrandMark } from "@/components/brand/brand-mark";
import { AppNav } from "@/components/layout/app-nav";
import { Button } from "@/components/ui/button";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="page-container sticky top-0 z-30">
        <div className="surface-inverted flex min-h-20 flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-b-[28px] px-5 py-4 md:flex-nowrap md:px-8">
          <Link aria-label="Página inicial" className="shrink-0" href="/">
            <BrandMark />
          </Link>
          <form action={signOutAction} className="md:order-3">
            <Button size="sm" type="submit" variant="outline">
              Sair
            </Button>
          </form>
          <div className="order-3 w-full overflow-x-auto md:order-2 md:w-auto md:flex-1 md:overflow-visible">
            <AppNav />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
