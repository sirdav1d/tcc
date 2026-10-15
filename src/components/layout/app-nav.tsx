"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Gamepad2, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Performance", icon: BarChart3 },
  { href: "/dashboard/configuracao", label: "Método", icon: Settings },
  { href: "/sdr", label: "Simulador", icon: Gamepad2 },
];

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegação da aplicação" className="flex min-w-0 gap-1 px-1 lg:min-w-max">
      {navItems.map(({ href, icon: Icon, label }) => {
        const isCurrent = pathname === href;

        return (
          <Link
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "brand-content-motion inline-flex h-10 items-center gap-2 rounded-full px-1.5 text-xs font-medium transition-colors duration-(--motion-fast) sm:text-sm lg:px-4",
              isCurrent
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" className="hidden size-4 lg:block" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
