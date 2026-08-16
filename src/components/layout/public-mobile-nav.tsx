"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { LANDING_NAV_ITEMS } from "@/constants/landing";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function PublicMobileNav() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          aria-label="Abrir navegação"
          className="lg:hidden"
          size="icon-sm"
          variant="outline"
        >
          <Menu className="size-4" />
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Navegação</SheetTitle>
          <SheetDescription>Acesse as seções da página.</SheetDescription>
        </SheetHeader>
        <nav aria-label="Navegação móvel" className="mt-6 grid gap-2">
          {LANDING_NAV_ITEMS.map((item) => (
            <SheetClose asChild key={item.href}>
              <Link
                className="rounded-sm px-3 py-2 text-sm font-medium hover:bg-muted"
                href={item.href}
              >
                {item.label}
              </Link>
            </SheetClose>
          ))}
          <SheetClose asChild>
            <Link
              className="rounded-sm px-3 py-2 text-sm font-medium hover:bg-muted"
              href="/dashboard"
            >
              Dashboard
            </Link>
          </SheetClose>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
