import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/actions/auth";
import { BrandMark } from "@/components/brand/brand-mark";
import { AppNav } from "@/components/layout/app-nav";
import { PageTransition } from "@/components/layout/page-transition";
import { Button } from "@/components/ui/button";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="header-offset min-h-screen bg-background text-foreground [--header-height:128px] lg:[--header-height:80px]">
      <header className="site-header page-container">
        <div className="surface-inverted flex h-(--header-height) flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-b-xl px-5 py-4 lg:flex-nowrap lg:px-8">
          <Link aria-label="Página inicial" className="shrink-0" href="/">
            <BrandMark />
          </Link>
          <form action={signOutAction} className="lg:order-3">
            <Button size="sm" type="submit" variant="outline-destructive">
              Sair
            </Button>
          </form>
          <div className="order-3 w-full min-w-0 overflow-x-auto lg:order-2 lg:w-auto lg:flex-1">
            <Suspense fallback={null}><AppNav /></Suspense>
          </div>
        </div>
      </header>
      <PageTransition>{children}</PageTransition>
    </div>
  );
}
