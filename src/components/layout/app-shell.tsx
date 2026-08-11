import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/actions/auth";
import { BrandMark } from "@/components/brand/brand-mark";
import { AppNav } from "@/components/layout/app-nav";
import { Button } from "@/components/ui/button";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-[8px]">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 md:flex-nowrap md:px-6">
          <Link className="shrink-0" href="/">
            <BrandMark />
          </Link>
          <form action={signOutAction}>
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
